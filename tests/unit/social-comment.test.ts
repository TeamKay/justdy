import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, accessMock, feedMock, cacheMock } =
  vi.hoisted(() => ({
    authMock: { api: { getSession: vi.fn() } },
    prismaMock: {
      user: { findUnique: vi.fn() },
      socialPost: { findFirst: vi.fn() },
      socialComment: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn(),
    },
    accessMock: {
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
    feedMock: { getSocialFeedViewer: vi.fn() },
    cacheMock: { revalidatePath: vi.fn() },
  }));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({ headers: vi.fn().mockResolvedValue(new Headers()) }));
vi.mock("next/cache", () => ({ revalidatePath: cacheMock.revalidatePath }));
vi.mock("@/lib/social/feed", () => ({ getSocialFeedViewer: feedMock.getSocialFeedViewer }));
vi.mock("@/lib/social/access", () => ({
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));
vi.mock("@/lib/social/validation", () => ({
  createSocialCommentSchema: {
    safeParse: vi.fn((input: unknown) => ({ success: true as const, data: input })),
  },
}));

import {
  createSocialComment,
  deleteSocialComment,
  getSocialPostComments,
} from "@/app/actions/social-comment";

const activeSession = { user: { id: "learner-123" } };
const activeUser = {
  id: "learner-123",
  status: "Active",
  emailVerified: true,
  socialProfile: { status: "ACTIVE" },
};

function useTransactionMock() {
  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof prismaMock) => Promise<unknown>) => callback(prismaMock),
  );
}

function activeViewer() {
  feedMock.getSocialFeedViewer.mockResolvedValue({
    id: "learner-123",
    isAuthenticated: true,
    hasActiveSocialProfile: true,
    canParticipate: true,
    participationMessage: null,
  });
}

describe("social comment privacy and lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.api.getSession.mockResolvedValue(null);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);
    prismaMock.socialPost.findFirst.mockResolvedValue({ id: "post-123" });
    prismaMock.socialComment.findFirst.mockResolvedValue(null);
    prismaMock.socialComment.findMany.mockResolvedValue([]);
    prismaMock.socialComment.create.mockResolvedValue({
      id: "comment-123",
      authorId: "learner-123",
      content: "A useful comment",
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
    });
    prismaMock.socialComment.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.socialComment.delete.mockResolvedValue({ id: "comment-123" });
    useTransactionMock();
    accessMock.visibleSocialPostWhere.mockReturnValue({ status: "PUBLISHED" });
    feedMock.getSocialFeedViewer.mockResolvedValue({
      id: "",
      isAuthenticated: false,
      hasActiveSocialProfile: false,
      canParticipate: false,
      participationMessage: null,
    });
  });

  it("uses the public-post access policy for guest comment retrieval", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue(null);
    const result = await getSocialPostComments("post-123");
    expect(result).toEqual({ success: false, error: "This post is unavailable for comments." });
    expect(prismaMock.socialPost.findFirst).toHaveBeenCalledWith({
      where: { id: "post-123", commentsEnabled: true, ...accessMock.publicSocialPostWhere },
      select: { id: true },
    });
    expect(prismaMock.socialComment.findMany).not.toHaveBeenCalled();
  });

  it("preserves visible replies while hiding removed parent content", async () => {
    activeViewer();
    prismaMock.socialComment.findMany.mockResolvedValue([
      {
        id: "removed-parent-123",
        status: "REMOVED",
        content: "Original deleted content",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        author: { id: "original-author", name: "Original Author", imageUrl: null, socialProfile: null },
        replies: [{
          id: "reply-123",
          content: "This reply should remain visible",
          createdAt: new Date("2026-12-01T11:00:00.000Z"),
          author: { id: "reply-author", name: "Reply Author", imageUrl: null, socialProfile: null },
        }],
      },
    ]);
    const result = await getSocialPostComments("post-123");
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.comments).toHaveLength(1);
    expect(result.comments[0]).toMatchObject({ id: "removed-parent-123", status: "REMOVED", content: "", author: null });
    expect(result.comments[0].replies).toHaveLength(1);
    expect(result.comments[0].replies[0].content).toBe("This reply should remain visible");
  });

  it("soft-deletes a comment instead of permanently deleting its reply thread", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);
    prismaMock.socialComment.findFirst.mockResolvedValue({
      id: "comment-123", authorId: "learner-123", post: { authorId: "post-author-456" },
    });
    const result = await deleteSocialComment("comment-123");
    expect(result).toEqual({ success: true });
    expect(prismaMock.socialComment.updateMany).toHaveBeenCalledWith({
      where: { id: "comment-123", status: "VISIBLE" }, data: { status: "REMOVED" },
    });
    expect(prismaMock.socialComment.delete).not.toHaveBeenCalled();
  });

  it("does not allow a reply to a removed parent comment", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);
    prismaMock.socialComment.findFirst.mockResolvedValue(null);
    const result = await createSocialComment({ postId: "post-123", parentId: "removed-parent-123", content: "A reply" });
    expect(result).toEqual({ success: false, error: "The comment you are replying to is unavailable." });
    expect(prismaMock.socialComment.create).not.toHaveBeenCalled();
    expect(prismaMock.socialComment.findFirst).toHaveBeenCalledWith({
      where: { id: "removed-parent-123", postId: "post-123", status: "VISIBLE" },
      select: { id: true },
    });
  });

  it("shows private-flagged commenter and replier identities to guests", async () => {
    prismaMock.socialComment.findMany.mockResolvedValue([{
      id: "private-comment-123",
      status: "VISIBLE",
      content: "A private member comment",
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
      author: {
        id: "private-author-123", name: "Private Author", imageUrl: "https://example.com/private-author.jpg",
        socialProfile: { username: "privateauthor", displayName: "Private Author" },
      },
      replies: [{
        id: "private-reply-123", content: "A private member reply",
        createdAt: new Date("2026-12-01T11:00:00.000Z"),
        author: {
          id: "private-replier-123", name: "Private Replier", imageUrl: "https://example.com/private-replier.jpg",
          socialProfile: { username: "privatereplier", displayName: "Private Replier" },
        },
      }],
    }]);
    const result = await getSocialPostComments("post-123");
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.comments[0].author).toEqual({
      id: "private-author-123", name: "Private Author", imageUrl: "https://example.com/private-author.jpg",
      socialProfile: { username: "privateauthor", displayName: "Private Author" },
    });
    expect(result.comments[0].replies[0].author).toEqual({
      id: "private-replier-123", name: "Private Replier", imageUrl: "https://example.com/private-replier.jpg",
      socialProfile: { username: "privatereplier", displayName: "Private Replier" },
    });
  });

  it("shows a private commenter's identity to a non-follower", async () => {
    feedMock.getSocialFeedViewer.mockResolvedValue({
      id: "non-follower-123", isAuthenticated: true, hasActiveSocialProfile: true,
      canParticipate: true, participationMessage: null,
    });
    prismaMock.socialComment.findMany.mockResolvedValue([{
      id: "private-comment-456", status: "VISIBLE", content: "A comment visible to a non-follower",
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
      author: {
        id: "private-author-456", name: "Private Author", imageUrl: "https://example.com/private-author.jpg",
        socialProfile: { username: "privateauthor", displayName: "Private Author" },
      },
      replies: [],
    }]);
    const result = await getSocialPostComments("post-123");
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.comments[0].author).toEqual({
      id: "private-author-456", name: "Private Author", imageUrl: "https://example.com/private-author.jpg",
      socialProfile: { username: "privateauthor", displayName: "Private Author" },
    });
  });
});
