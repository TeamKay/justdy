import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  uploadedMedia: {
    count: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  txUploadedMedia: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  transaction: vi.fn(),
  storageDelete: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prismaMock = {
    uploadedMedia: mocks.uploadedMedia,
    $transaction: mocks.transaction,
  };

  return {
    __esModule: true,
    default: prismaMock,
    prisma: prismaMock,
  };
});

vi.mock("@/lib/storage/r2", () => ({
  r2Storage: {
    delete: mocks.storageDelete,
  },
}));

import { GET } from "@/app/api/cron/social-media-cleanup/route";

const CRON_SECRET = "test-social-media-cleanup-secret";

function cronRequest(authorized = true) {
  return new Request("http://localhost/api/cron/social-media-cleanup", {
    method: "GET",
    headers: authorized
      ? { authorization: `Bearer ${CRON_SECRET}` }
      : { authorization: "Bearer incorrect-secret" },
  });
}

function mediaRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: "media-1",
    storageKey: "social/abandoned-image.jpg",
    purpose: "SOCIAL_POST",
    type: "IMAGE",
    status: "UPLOADED",
    ...overrides,
  };
}

async function responseJson(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

describe("GET /api/cron/social-media-cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = CRON_SECRET;

    mocks.transaction.mockImplementation(
      async (callback: (tx: { uploadedMedia: typeof mocks.txUploadedMedia }) => unknown) =>
        callback({ uploadedMedia: mocks.txUploadedMedia }),
    );

    mocks.uploadedMedia.count.mockResolvedValue(0);
    mocks.uploadedMedia.findFirst.mockResolvedValue(null);
    mocks.uploadedMedia.deleteMany.mockResolvedValue({ count: 1 });
    mocks.txUploadedMedia.findMany.mockResolvedValue([]);
    mocks.txUploadedMedia.updateMany.mockResolvedValue({ count: 0 });
    mocks.storageDelete.mockResolvedValue(undefined);
  });

  it("rejects requests without the configured cron secret", async () => {
    const response = await GET(cronRequest(false));

    expect(response.status).toBe(401);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.storageDelete).not.toHaveBeenCalled();
  });

  it("selects abandoned SOCIAL_POST media older than the retention period and deletes it", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "post-image-1",
        purpose: "SOCIAL_POST",
        type: "IMAGE",
        status: "UPLOADED",
      }),
    ]);
    mocks.txUploadedMedia.updateMany.mockResolvedValue({ count: 1 });

    const response = await GET(cronRequest());
    const body = await responseJson(response);

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                expect.objectContaining({
                  status: "UPLOADED",
                  createdAt: { lt: expect.any(Date) },
                }),
                expect.objectContaining({ status: "DELETING" }),
              ]),
            }),
          ]),
          OR: expect.arrayContaining([
            expect.objectContaining({
              purpose: "SOCIAL_POST",
              type: { in: ["IMAGE", "VIDEO"] },
              posts: { none: expect.any(Object) },
            }),
            expect.objectContaining({
              purpose: "SOCIAL_ANSWER",
              type: "IMAGE",
              answerAttachments: { none: expect.any(Object) },
            }),
          ]),
        }),
        take: 100,
      }),
    );
    expect(mocks.txUploadedMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["post-image-1"] },
          status: "UPLOADED",
        }),
        data: { status: "DELETING" },
      }),
    );
    expect(mocks.storageDelete).toHaveBeenCalledWith("social/abandoned-image.jpg");
   expect(mocks.uploadedMedia.deleteMany).toHaveBeenCalledWith(
  expect.objectContaining({
    where: expect.objectContaining({
      id: { in: ["post-image-1"] },
      status: "DELETING",
      OR: expect.arrayContaining([
        expect.objectContaining({
          purpose: "SOCIAL_POST",
          type: { in: ["IMAGE", "VIDEO"] },
          posts: { none: {} },
        }),
        expect.objectContaining({
          purpose: "SOCIAL_ANSWER",
          type: "IMAGE",
          answerAttachments: { none: {} },
        }),
      ]),
    }),
  }),
);
    expect(body).toEqual(expect.objectContaining({ ok: true }));
  });

  it("cleans up abandoned SOCIAL_ANSWER images", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "answer-image-1",
        storageKey: "answers/abandoned-diagram.png",
        purpose: "SOCIAL_ANSWER",
        type: "IMAGE",
      }),
    ]);
    mocks.txUploadedMedia.updateMany.mockResolvedValue({ count: 1 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.storageDelete).toHaveBeenCalledWith("answers/abandoned-diagram.png");
    expect(mocks.uploadedMedia.deleteMany).toHaveBeenCalled();
  });

  it("does not delete answer images that are attached to an answer", async () => {
    // The query must exclude media with an answer attachment. Returning no
    // eligible rows simulates the database enforcing that filter.
    mocks.txUploadedMedia.findMany.mockResolvedValue([]);

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            expect.objectContaining({
              purpose: "SOCIAL_ANSWER",
              type: "IMAGE",
              answerAttachments: { none: expect.any(Object) },
            }),
          ]),
        }),
      }),
    );
    expect(mocks.storageDelete).not.toHaveBeenCalled();
    expect(mocks.uploadedMedia.deleteMany).not.toHaveBeenCalled();
  });

  it("keeps a failed R2 deletion in DELETING state so a later run can retry", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "retry-image-1",
        status: "DELETING",
      }),
    ]);
    mocks.storageDelete.mockRejectedValueOnce(new Error("R2 temporarily unavailable"));
    mocks.uploadedMedia.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);
    mocks.uploadedMedia.findFirst.mockResolvedValue({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const response = await GET(cronRequest());
    const body = await responseJson(response);

    expect(response.status).toBe(207);
    expect(mocks.storageDelete).toHaveBeenCalledWith("social/abandoned-image.jpg");
    expect(mocks.uploadedMedia.deleteMany).not.toHaveBeenCalled();
    expect(body).toEqual(expect.objectContaining({ ok: false }));
  });

  it("retries media already reserved as DELETING without reserving it again", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "already-deleting",
        status: "DELETING",
      }),
    ]);

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.storageDelete).toHaveBeenCalledWith("social/abandoned-image.jpg");
    expect(mocks.txUploadedMedia.updateMany).not.toHaveBeenCalled();
    expect(mocks.uploadedMedia.deleteMany).toHaveBeenCalled();
  });

  it("cleans up abandoned PROFILE_IMAGE uploads after the retention period", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "abandoned-profile-image",
        storageKey: "users/user-1/profile_image/old.jpg",
        purpose: "PROFILE_IMAGE",
        type: "IMAGE",
        status: "UPLOADED",
      }),
    ]);
    mocks.txUploadedMedia.updateMany.mockResolvedValue({ count: 1 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                expect.objectContaining({
                  status: "UPLOADED",
                  createdAt: { lt: expect.any(Date) },
                }),
                expect.objectContaining({ status: "DELETING" }),
              ]),
            }),
          ]),
          status: { in: ["UPLOADED", "DELETING"] },
          OR: expect.arrayContaining([
            expect.objectContaining({
              purpose: "PROFILE_IMAGE",
              type: "IMAGE",
            }),
          ]),
        }),
      }),
    );
    expect(mocks.txUploadedMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["abandoned-profile-image"] },
          status: "UPLOADED",
        }),
        data: { status: "DELETING" },
      }),
    );
    expect(mocks.storageDelete).toHaveBeenCalledWith(
      "users/user-1/profile_image/old.jpg",
    );
    expect(mocks.uploadedMedia.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["abandoned-profile-image"] },
          status: "DELETING",
        }),
      }),
    );
  });

  it("retries recently replaced PROFILE_IMAGE records without waiting 24 hours", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "recently-replaced-profile-image",
        storageKey: "users/user-1/profile_image/recent.jpg",
        purpose: "PROFILE_IMAGE",
        type: "IMAGE",
        status: "DELETING",
        createdAt: new Date(),
      }),
    ]);

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                expect.objectContaining({ status: "DELETING" }),
              ]),
            }),
          ]),
        }),
      }),
    );
    expect(mocks.storageDelete).toHaveBeenCalledWith(
      "users/user-1/profile_image/recent.jpg",
    );
    expect(mocks.uploadedMedia.deleteMany).toHaveBeenCalled();
  });

  it("retries deletion of replaced PROFILE_IMAGE records", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([
      mediaRecord({
        id: "replaced-profile-image",
        storageKey: "users/user-1/profile_image/replaced.jpg",
        purpose: "PROFILE_IMAGE",
        type: "IMAGE",
        status: "DELETING",
      }),
    ]);

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.updateMany).not.toHaveBeenCalled();
    expect(mocks.storageDelete).toHaveBeenCalledWith(
      "users/user-1/profile_image/replaced.jpg",
    );
    expect(mocks.uploadedMedia.deleteMany).toHaveBeenCalled();
  });

  it("never selects currently ATTACHED PROFILE_IMAGE records for deletion", async () => {
    mocks.txUploadedMedia.findMany.mockResolvedValue([]);

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: ["UPLOADED", "DELETING"] },
          OR: expect.arrayContaining([
            expect.objectContaining({
              purpose: "PROFILE_IMAGE",
              type: "IMAGE",
            }),
          ]),
        }),
      }),
    );
    expect(mocks.storageDelete).not.toHaveBeenCalled();
    expect(mocks.uploadedMedia.deleteMany).not.toHaveBeenCalled();
  });

  it("limits each cleanup batch to 100 records", async () => {
    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mocks.txUploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });
});
