import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, accessMock, authorizationMock } = vi.hoisted(() => ({
  authMock: { api: { getSession: vi.fn() } },
  prismaMock: {
    user: { findUnique: vi.fn() },
    uploadedMedia: { findFirst: vi.fn(), updateMany: vi.fn() },
    socialStory: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    socialStoryView: { upsert: vi.fn() },
    $transaction: vi.fn(),
  },
  accessMock: { getActiveSocialViewer: vi.fn() },
  authorizationMock: {
    evaluateSocialParticipationEligibility: vi.fn(),
    getSocialParticipationError: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/social/access", () => ({
  getActiveSocialViewer: accessMock.getActiveSocialViewer,
}));
vi.mock("@/lib/social/authorization-policy", () => authorizationMock);

import {
  createSocialStory,
  deleteSocialStory,
  getVisibleSocialStories,
  recordSocialStoryView,
} from "@/app/actions/social-story";

const session = { user: { id: "author-1" } };
const activeUser = {
  id: "author-1",
  status: "Active",
  emailVerified: true,
  socialProfile: { id: "profile-1", status: "ACTIVE" },
};
const activeViewer = { id: "viewer-1" };

function useTransactionMock() {
  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
      callback(prismaMock),
  );
}

describe("social Story actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.api.getSession.mockResolvedValue(session);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);
    accessMock.getActiveSocialViewer.mockResolvedValue(activeViewer);
    authorizationMock.evaluateSocialParticipationEligibility.mockReturnValue({ eligible: true });
    authorizationMock.getSocialParticipationError.mockReturnValue(null);
    prismaMock.uploadedMedia.findFirst.mockResolvedValue({ id: "media-1" });
    prismaMock.uploadedMedia.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.socialStory.create.mockResolvedValue({
      id: "story-1",
      caption: "A learning moment",
      visibility: "FOLLOWERS",
      status: "ACTIVE",
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: new Date(),
      media: { id: "media-1", type: "IMAGE", mimeType: "image/jpeg", fileName: "lesson.jpg" },
    });
    prismaMock.socialStory.findMany.mockResolvedValue([]);
    prismaMock.socialStory.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.socialStoryView.upsert.mockResolvedValue({});
    useTransactionMock();
  });

  it("rejects Story creation by guests", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const result = await createSocialStory({
      mediaId: "media-1",
      caption: "A learning moment",
      visibility: "PUBLIC",
    });

    expect(result).toMatchObject({ success: false });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid Story input before querying the database", async () => {
    const result = await createSocialStory({
      mediaId: "",
      caption: "x".repeat(501),
      visibility: "INVALID",
    });

    expect(result).toMatchObject({ success: false });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("attaches owned SOCIAL_STORY media and creates a 24-hour Story", async () => {
    const before = Date.now();

    const result = await createSocialStory({
      mediaId: "media-1",
      caption: "A learning moment",
      visibility: "FOLLOWERS",
    });

    expect(result).toMatchObject({ success: true, story: { id: "story-1" } });
    expect(prismaMock.uploadedMedia.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "media-1",
          uploaderId: "author-1",
          purpose: "SOCIAL_STORY",
          type: { in: ["IMAGE", "VIDEO"] },
          status: "UPLOADED",
        }),
      }),
    );
    expect(prismaMock.uploadedMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: "media-1", status: "UPLOADED" }),
        data: { status: "ATTACHED" },
      }),
    );

    const createCall = prismaMock.socialStory.create.mock.calls[0][0];
    expect(createCall.data.authorId).toBe("author-1");
    expect(createCall.data.mediaId).toBe("media-1");
    expect(createCall.data.visibility).toBe("FOLLOWERS");
    expect(createCall.data.status).toBe("ACTIVE");
    expect(createCall.data.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 24 * 60 * 60 * 1000,
    );
    expect(createCall.data.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 24 * 60 * 60 * 1000 + 100,
    );
  });

  it("rejects media that is not owned, uploaded, and registered for Stories", async () => {
    prismaMock.uploadedMedia.findFirst.mockResolvedValue(null);

    const result = await createSocialStory({
      mediaId: "someone-elses-media",
      visibility: "PUBLIC",
    });

    expect(result).toMatchObject({ success: false });
    expect(prismaMock.socialStory.create).not.toHaveBeenCalled();
    expect(prismaMock.uploadedMedia.updateMany).not.toHaveBeenCalled();
  });

  it("does not create a Story if the media attachment reservation loses a race", async () => {
    prismaMock.uploadedMedia.updateMany.mockResolvedValue({ count: 0 });

    const result = await createSocialStory({
      mediaId: "media-1",
      visibility: "PUBLIC",
    });

    expect(result).toMatchObject({ success: false });
    expect(prismaMock.socialStory.create).not.toHaveBeenCalled();
  });

  it("returns only currently active, unexpired Stories and applies viewer visibility and block filters", async () => {
    const result = await getVisibleSocialStories();

    expect(result).toMatchObject({ success: true, stories: [] });
    const query = prismaMock.socialStory.findMany.mock.calls[0][0];
    expect(query.where.status).toBe("ACTIVE");
    expect(query.where.expiresAt.gt).toBeInstanceOf(Date);
    expect(query.where.author).toEqual({
      status: "Active",
      socialProfile: { is: { status: "ACTIVE" } },
    });
    expect(query.where.AND).toEqual([
      expect.objectContaining({
        OR: expect.arrayContaining([
          { authorId: "viewer-1" },
          { visibility: "PUBLIC" },
          expect.objectContaining({ visibility: "FOLLOWERS" }),
        ]),
      }),
      {
        author: {
          socialBlocksInitiated: { none: { blockedId: "author-1" } },
          socialBlocksReceived: { none: { blockerId: "author-1" } },
        },
      },
    ]);
  });

  it("limits guests to PUBLIC Stories", async () => {
    authMock.api.getSession.mockResolvedValue(null);
    accessMock.getActiveSocialViewer.mockResolvedValue(null);

    await getVisibleSocialStories();

    const query = prismaMock.socialStory.findMany.mock.calls[0][0];
    expect(query.where.AND[0]).toEqual({ visibility: "PUBLIC" });
    expect(query.where.AND[1]).toEqual({});
  });

  it("filters to one validated Story when a Story id is supplied", async () => {
    await getVisibleSocialStories({ storyId: "story-1" });

    expect(prismaMock.socialStory.findMany.mock.calls[0][0].where.id).toBe("story-1");
  });

  it("rejects malformed Story lookup input", async () => {
    const result = await getVisibleSocialStories({ storyId: "" });

    expect(result).toMatchObject({ success: false, stories: [] });
    expect(prismaMock.socialStory.findMany).not.toHaveBeenCalled();
  });

  it("rejects view recording from guests", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const result = await recordSocialStoryView({ storyId: "story-1" });

    expect(result).toMatchObject({ success: false });
    expect(prismaMock.socialStoryView.upsert).not.toHaveBeenCalled();
  });

  it("rejects a view when the Story is expired, hidden, removed, blocked, or not visible", async () => {
    prismaMock.socialStory.findMany.mockResolvedValue([]);
    // The action uses findFirst for the view-eligibility lookup.
    prismaMock.socialStory.findFirst.mockResolvedValue(null);

    const result = await recordSocialStoryView({ storyId: "story-1" });

    expect(result).toMatchObject({ success: false });
    expect(prismaMock.socialStoryView.upsert).not.toHaveBeenCalled();
  });

  it("records a view using the unique Story-viewer key", async () => {
    prismaMock.socialStory.findFirst.mockResolvedValue({
      id: "story-1",
      authorId: "author-2",
    });

    const result = await recordSocialStoryView({ storyId: "story-1" });

    expect(result).toEqual({ success: true, recorded: true });
    expect(prismaMock.socialStoryView.upsert).toHaveBeenCalledWith({
      where: { storyId_viewerId: { storyId: "story-1", viewerId: "viewer-1" } },
      create: { storyId: "story-1", viewerId: "viewer-1" },
      update: {},
    });
  });

  it("does not count the author's own Story as a view", async () => {
    prismaMock.socialStory.findFirst.mockResolvedValue({
      id: "story-1",
      authorId: "viewer-1",
    });

    const result = await recordSocialStoryView({ storyId: "story-1" });

    expect(result).toEqual({ success: true, recorded: false });
    expect(prismaMock.socialStoryView.upsert).not.toHaveBeenCalled();
  });

  it("soft-removes only the signed-in author's active Story", async () => {
    const result = await deleteSocialStory({ storyId: "story-1" });

    expect(result).toEqual({ success: true });
    expect(prismaMock.socialStory.updateMany).toHaveBeenCalledWith({
      where: { id: "story-1", authorId: "author-1", status: "ACTIVE" },
      data: { status: "REMOVED" },
    });
  });

  it("rejects deletion when the Story is not owned or no longer active", async () => {
    prismaMock.socialStory.updateMany.mockResolvedValue({ count: 0 });

    const result = await deleteSocialStory({ storyId: "story-1" });

    expect(result).toMatchObject({ success: false });
  });
});
