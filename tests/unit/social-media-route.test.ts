import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, accessMock, storageMock } = vi.hoisted(() => ({
  authMock: { api: { getSession: vi.fn() } },
  prismaMock: { uploadedMedia: { findFirst: vi.fn() } },
  accessMock: {
    getActiveSocialViewer: vi.fn(),
    visibleSocialPostWhere: vi.fn(),
    publicSocialPostWhere: {
      status: "PUBLISHED",
      visibility: "PUBLIC",
      author: {
        is: {
          status: "Active",
          socialProfile: { is: { status: "ACTIVE", isPrivate: false } },
        },
      },
    },
  },
  storageMock: { createR2DownloadUrl: vi.fn() },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({ headers: vi.fn().mockResolvedValue(new Headers()) }));
vi.mock("@/lib/social/access", () => ({
  getActiveSocialViewer: accessMock.getActiveSocialViewer,
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));
vi.mock("@/lib/storage/r2", () => ({ createR2DownloadUrl: storageMock.createR2DownloadUrl }));

import { GET } from "@/app/api/storage/media/[mediaId]/route";

const publicPostWhere = accessMock.publicSocialPostWhere;
const activeViewer = { id: "member-123" };
const mediaRecord = { storageKey: "social-posts/image-123.jpg" };
const downloadUrl = "https://storage.example.com/signed-image-url";

function makeContext(mediaId = "media-123") {
  return { params: Promise.resolve({ mediaId }) };
}

function makeRequest() {
  return new Request("http://localhost/api/storage/media/media-123");
}

function expectedGuestStoryWhere() {
  return {
    status: "ACTIVE",
    expiresAt: { gt: expect.any(Date) },
    author: {
      is: {
        status: "Active",
        socialProfile: { is: { status: "ACTIVE" } },
      },
    },
    visibility: "PUBLIC",
  };
}

function expectedActiveViewerStoryWhere(viewerId: string) {
  return {
    status: "ACTIVE",
    expiresAt: { gt: expect.any(Date) },
    author: {
      is: {
        status: "Active",
        socialProfile: { is: { status: "ACTIVE" } },
        socialBlocksInitiated: { none: { blockedId: viewerId } },
        socialBlocksReceived: { none: { blockerId: viewerId } },
      },
    },
    OR: [
      { authorId: viewerId },
      { visibility: "PUBLIC" },
      {
        visibility: "FOLLOWERS",
        author: {
          is: {
            socialFollowsReceived: {
              some: { followerId: viewerId, status: "ACCEPTED" },
            },
          },
        },
      },
    ],
  };
}

function expectMediaLookup(
  expectedPostWhere: Record<string, unknown>,
  expectedStoryWhere: Record<string, unknown>,
) {
  expect(prismaMock.uploadedMedia.findFirst).toHaveBeenCalledWith({
    where: {
      id: "media-123",
      status: "ATTACHED",
      OR: [
        {
          purpose: "SOCIAL_POST",
          type: { in: ["IMAGE", "VIDEO"] },
          posts: { some: { post: { is: expectedPostWhere } } },
        },
        {
          purpose: "SOCIAL_ANSWER",
          type: "IMAGE",
          answerAttachments: {
            some: {
              answer: {
                is: {
                  status: "VISIBLE",
                  question: { is: { post: { is: expectedPostWhere } } },
                },
              },
            },
          },
        },
        {
          purpose: "SOCIAL_STORY",
          type: { in: ["IMAGE", "VIDEO"] },
          story: { is: expectedStoryWhere },
        },
      ],
    },
    select: { storageKey: true },
  });
}

describe("Social media delivery API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.api.getSession.mockResolvedValue(null);
    accessMock.getActiveSocialViewer.mockResolvedValue(null);
    accessMock.visibleSocialPostWhere.mockReturnValue({
      status: "PUBLISHED",
      visibility: "PUBLIC",
    });
    prismaMock.uploadedMedia.findFirst.mockResolvedValue(mediaRecord);
    storageMock.createR2DownloadUrl.mockResolvedValue(downloadUrl);
  });

  it("allows guests to retrieve media attached to public posts, visible answers, and public Stories", async () => {
    const response = await GET(makeRequest(), makeContext());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(downloadUrl);
    expectMediaLookup(publicPostWhere, expectedGuestStoryWhere());
    expect(accessMock.getActiveSocialViewer).not.toHaveBeenCalled();
    expect(storageMock.createR2DownloadUrl).toHaveBeenCalledWith(mediaRecord.storageKey);
  });

  it("uses social visibility rules for members with active social profiles", async () => {
    authMock.api.getSession.mockResolvedValue({ user: { id: "member-123" } });
    accessMock.getActiveSocialViewer.mockResolvedValue(activeViewer);
    const visibleWhere = {
      status: "PUBLISHED",
      visibility: { in: ["PUBLIC", "FOLLOWERS"] },
    };
    accessMock.visibleSocialPostWhere.mockReturnValue(visibleWhere);

    const response = await GET(makeRequest(), makeContext());
    expect(response.status).toBe(302);
    expect(accessMock.getActiveSocialViewer).toHaveBeenCalledWith("member-123");
    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith("member-123");
    expectMediaLookup(visibleWhere, expectedActiveViewerStoryWhere("member-123"));
  });

  it("limits signed-in members without active social profiles to public post, answer, and Story media", async () => {
    authMock.api.getSession.mockResolvedValue({ user: { id: "member-456" } });
    accessMock.getActiveSocialViewer.mockResolvedValue(null);

    const response = await GET(makeRequest(), makeContext());
    expect(response.status).toBe(302);
    expect(accessMock.getActiveSocialViewer).toHaveBeenCalledWith("member-456");
    expectMediaLookup(publicPostWhere, {
      ...expectedGuestStoryWhere(),
      author: {
        is: {
          status: "Active",
          socialProfile: { is: { status: "ACTIVE" } },
          socialBlocksInitiated: { none: { blockedId: "member-456" } },
          socialBlocksReceived: { none: { blockerId: "member-456" } },
        },
      },
    });
    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("requires Stories to be active and unexpired", async () => {
    await GET(makeRequest(), makeContext());
    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const storyWhere = query.where.OR[2].story.is;
    expect(storyWhere.status).toBe("ACTIVE");
    expect(storyWhere.expiresAt).toEqual({ gt: expect.any(Date) });
  });

  it("allows only image and video media for Stories", async () => {
    await GET(makeRequest(), makeContext());
    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    expect(query.where.OR[2].type).toEqual({ in: ["IMAGE", "VIDEO"] });
  });

  it("does not expose FOLLOWERS or ONLY_ME Stories to guests", async () => {
    await GET(makeRequest(), makeContext());
    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const storyWhere = query.where.OR[2].story.is;
    expect(storyWhere.visibility).toBe("PUBLIC");
    expect(storyWhere.OR).toBeUndefined();
  });

  it("allows active members their own Stories, public Stories, and accepted-followers Stories", async () => {
    authMock.api.getSession.mockResolvedValue({ user: { id: "member-123" } });
    accessMock.getActiveSocialViewer.mockResolvedValue(activeViewer);
    await GET(makeRequest(), makeContext());

    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const storyWhere = query.where.OR[2].story.is;
    expect(storyWhere.OR).toEqual([
      { authorId: "member-123" },
      { visibility: "PUBLIC" },
      {
        visibility: "FOLLOWERS",
        author: {
          is: {
            socialFollowsReceived: {
              some: { followerId: "member-123", status: "ACCEPTED" },
            },
          },
        },
      },
    ]);
    expect(storyWhere.OR).not.toContainEqual({ visibility: "ONLY_ME" });
  });

  it("prevents Story access when either user has blocked the other", async () => {
    authMock.api.getSession.mockResolvedValue({ user: { id: "member-123" } });
    accessMock.getActiveSocialViewer.mockResolvedValue(activeViewer);
    await GET(makeRequest(), makeContext());

    const query = prismaMock.uploadedMedia.findFirst.mock.calls[0][0];
    const authorWhere = query.where.OR[2].story.is.author.is;
    expect(authorWhere.socialBlocksInitiated).toEqual({ none: { blockedId: "member-123" } });
    expect(authorWhere.socialBlocksReceived).toEqual({ none: { blockerId: "member-123" } });
  });

  it("returns 404 when the media does not exist or is not accessible", async () => {
    prismaMock.uploadedMedia.findFirst.mockResolvedValue(null);
    const response = await GET(makeRequest(), makeContext());
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Media not found." });
    expect(storageMock.createR2DownloadUrl).not.toHaveBeenCalled();
  });

  it("returns 404 when the media ID is empty", async () => {
    const response = await GET(makeRequest(), makeContext(""));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Media not found." });
    expect(prismaMock.uploadedMedia.findFirst).not.toHaveBeenCalled();
  });

  it("returns 500 when signed media URL generation fails", async () => {
    storageMock.createR2DownloadUrl.mockRejectedValue(new Error("Storage unavailable"));
    const response = await GET(makeRequest(), makeContext());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Unable to retrieve this media." });
  });

  it("uses private no-store caching and a no-referrer policy", async () => {
    const response = await GET(makeRequest(), makeContext());
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });
});
