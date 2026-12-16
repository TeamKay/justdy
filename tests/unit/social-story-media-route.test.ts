import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, accessMock, storageMock } = vi.hoisted(() => ({
  authMock: { api: { getSession: vi.fn() } },
  prismaMock: { uploadedMedia: { findFirst: vi.fn() } },
  accessMock: {
    getActiveSocialViewer: vi.fn(),
    visibleSocialPostWhere: vi.fn(() => ({ id: "visible-posts" })),
    publicSocialPostWhere: { id: "public-posts" },
  },
  storageMock: { createR2DownloadUrl: vi.fn() },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("@/lib/social/access", () => accessMock);
vi.mock("@/lib/storage/r2", () => storageMock);

import { GET } from "@/app/api/storage/media/[mediaId]/route";

type StoryAuthorWhere = {
  status?: string;
  socialProfile?: { is?: { status?: string } };
  socialBlocksInitiated?: { none: { blockedId: string } };
  socialBlocksReceived?: { none: { blockerId: string } };
};

type StoryWhere = {
  status?: string;
  expiresAt?: { gt?: Date };
  visibility?: string;
  OR?: unknown;
  author?: { is?: StoryAuthorWhere };
};

type MediaQueryBranch = {
  purpose?: string;
  type?: { in?: string[] };
  story?: { is: StoryWhere };
};

function makeContext(mediaId = "media-1") {
  return { params: Promise.resolve({ mediaId }) };
}

describe("SOCIAL_STORY media delivery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.api.getSession.mockResolvedValue({ user: { id: "viewer-1" } });
    accessMock.getActiveSocialViewer.mockResolvedValue({ id: "viewer-1" });
    storageMock.createR2DownloadUrl.mockResolvedValue("https://r2.example/signed-media");
    prismaMock.uploadedMedia.findFirst.mockResolvedValue({ storageKey: "stories/media-1" });
  });

  it("returns a private no-store redirect for authorized Story media", async () => {
    const response = await GET(
      new Request("https://justdy.example/api/storage/media/media-1"),
      makeContext(),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://r2.example/signed-media");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("queries only attached image/video Story media that is active and unexpired", async () => {
    await GET(
      new Request("https://justdy.example/api/storage/media/media-1"),
      makeContext(),
    );

    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const storyBranch = query.where.OR.find(
      (branch: MediaQueryBranch) => branch.purpose === "SOCIAL_STORY",
    );

    expect(storyBranch).toBeDefined();
    expect(query.where.status).toBe("ATTACHED");
    expect(storyBranch!.type).toEqual({ in: ["IMAGE", "VIDEO"] });
    expect(storyBranch!.story!.is.status).toBe("ACTIVE");
    expect(storyBranch!.story!.is.expiresAt.gt).toBeInstanceOf(Date);
    expect(storyBranch!.story!.is.author!.is!.status).toBe("Active");
    expect(storyBranch!.story!.is.author!.is!.socialProfile!.is!.status).toBe("ACTIVE");
  });

  it("applies both block directions to signed-in viewers", async () => {
    await GET(
      new Request("https://justdy.example/api/storage/media/media-1"),
      makeContext(),
    );

    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const author = query.where.OR.find(
      (branch: MediaQueryBranch) => branch.purpose === "SOCIAL_STORY",
    )!.story!.is.author!.is!;

    expect(author.socialBlocksInitiated).toEqual({
      none: { blockedId: "viewer-1" },
    });
    expect(author.socialBlocksReceived).toEqual({
      none: { blockerId: "viewer-1" },
    });
  });

  it("allows guests to query PUBLIC Stories only", async () => {
    authMock.api.getSession.mockResolvedValue(null);
    accessMock.getActiveSocialViewer.mockResolvedValue(null);

    await GET(
      new Request("https://justdy.example/api/storage/media/media-1"),
      makeContext(),
    );

    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const storyWhere = query.where.OR.find(
      (branch: MediaQueryBranch) => branch.purpose === "SOCIAL_STORY",
    )!.story!.is;

    expect(storyWhere.visibility).toBe("PUBLIC");
    expect(storyWhere.OR).toBeUndefined();
  });

  it("returns 404 when the media is not authorized or the Story is unavailable", async () => {
    prismaMock.uploadedMedia.findFirst.mockResolvedValue(null);

    const response = await GET(
      new Request("https://justdy.example/api/storage/media/media-1"),
      makeContext(),
    );

    expect(response.status).toBe(404);
  });

  it("returns 500 when signed download URL generation fails", async () => {
    storageMock.createR2DownloadUrl.mockRejectedValue(new Error("Storage unavailable"));

    const response = await GET(
      new Request("https://justdy.example/api/storage/media/media-1"),
      makeContext(),
    );

    expect(response.status).toBe(500);
  });
});
