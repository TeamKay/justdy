import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock } = vi.hoisted(() => ({
  authMock: {
    api: { getSession: vi.fn() },
  },
  prismaMock: {
    user: { findUnique: vi.fn() },
    socialProfile: { findFirst: vi.fn() },
    socialPost: { findFirst: vi.fn() },
    socialComment: { findFirst: vi.fn() },
    socialBlock: { findFirst: vi.fn() },
    socialFollow: { findUnique: vi.fn() },
    socialReport: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

import { createSocialReport } from "@/app/actions/social-report";

const session = {
  user: { id: "reporter-123" },
};

const activeUser = {
  id: "reporter-123",
  status: "Active",
  emailVerified: true,
  socialProfile: { status: "ACTIVE" },
};

const publicPost = {
  id: "post-123",
  authorId: "author-456",
  visibility: "PUBLIC",
  author: {
    socialProfile: { isPrivate: false },
  },
};

function useTransactionMock() {
  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
      callback(prismaMock),
  );
}

describe("social report submission", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.api.getSession.mockResolvedValue(session);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    prismaMock.socialProfile.findFirst.mockResolvedValue({
      id: "profile-456",
      userId: "author-456",
    });

    prismaMock.socialPost.findFirst.mockResolvedValue(publicPost);
    prismaMock.socialComment.findFirst.mockResolvedValue({
      id: "comment-123",
      authorId: "author-456",
      postId: "post-123",
    });

    prismaMock.socialBlock.findFirst.mockResolvedValue(null);
    prismaMock.socialFollow.findUnique.mockResolvedValue(null);
    prismaMock.socialReport.findFirst.mockResolvedValue(null);
    prismaMock.socialReport.create.mockResolvedValue({ id: "report-123" });

    useTransactionMock();
  });

  it("rejects guests", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
    });

    expect(result).toEqual({
      success: false,
      error: "Please sign in to report content.",
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects unverified accounts", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      emailVerified: false,
    });

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("rejects suspended accounts", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      status: "Suspended",
    });

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("rejects invalid target types", async () => {
    const result = await createSocialReport({
      targetType: "MESSAGE",
      targetId: "target-123",
      reason: "SPAM",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid report reasons", async () => {
    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "ILLEGAL_REASON",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects report details longer than 2000 characters", async () => {
    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "OTHER",
      details: "x".repeat(2001),
    });

    expect(result.success).toBe(false);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects reporting one's own profile", async () => {
    prismaMock.socialProfile.findFirst.mockResolvedValue({
      id: "own-profile",
      userId: "reporter-123",
    });

    const result = await createSocialReport({
      targetType: "PROFILE",
      targetId: "own-profile",
      reason: "OTHER",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("rejects reporting one's own post", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      ...publicPost,
      authorId: "reporter-123",
    });

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "own-post",
      reason: "SPAM",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("rejects reporting one's own comment", async () => {
    prismaMock.socialComment.findFirst.mockResolvedValue({
      id: "own-comment",
      authorId: "reporter-123",
      postId: "post-123",
    });

    const result = await createSocialReport({
      targetType: "COMMENT",
      targetId: "own-comment",
      reason: "HARASSMENT",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("allows reporting another member's public post", async () => {
    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
      details: "This post appears to be spam.",
    });

    expect(result).toEqual({
      success: true,
      message: "Your report has been submitted for review.",
    });

    expect(prismaMock.socialReport.create).toHaveBeenCalledWith({
      data: {
        reporterId: "reporter-123",
        targetType: "POST",
        targetId: "post-123",
        reason: "SPAM",
        details: "This post appears to be spam.",
        status: "OPEN",
      },
      select: { id: true },
    });
  });

  it("rejects reporting a blocked profile", async () => {
    prismaMock.socialBlock.findFirst.mockResolvedValue({
      id: "block-123",
    });

    const result = await createSocialReport({
      targetType: "PROFILE",
      targetId: "profile-456",
      reason: "HARASSMENT",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("rejects reporting a post from a blocked account", async () => {
    prismaMock.socialBlock.findFirst.mockResolvedValue({
      id: "block-123",
    });

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });


  it("allows reporting a public post from a private profile without following", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      ...publicPost,
      author: {
        socialProfile: { isPrivate: true },
      },
    });

    prismaMock.socialFollow.findUnique.mockResolvedValue(null);

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "private-public-post",
      reason: "OTHER",
    });

    expect(result.success).toBe(true);
    expect(prismaMock.socialReport.create).toHaveBeenCalled();
    expect(prismaMock.socialFollow.findUnique).not.toHaveBeenCalled();
  });

  it("rejects followers-only posts from private profiles without an accepted follow", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      ...publicPost,
      visibility: "FOLLOWERS",
      author: {
        socialProfile: { isPrivate: true },
      },
    });

    prismaMock.socialFollow.findUnique.mockResolvedValue({
      status: "PENDING",
    });

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "private-followers-post",
      reason: "OTHER",
    });

    expect(result.success).toBe(false);
    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("allows reporting another person's comment on one's own post", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      ...publicPost,
      authorId: "reporter-123",
    });

    const result = await createSocialReport({
      targetType: "COMMENT",
      targetId: "comment-123",
      reason: "HARASSMENT",
    });

    expect(result.success).toBe(true);
    expect(prismaMock.socialReport.create).toHaveBeenCalled();
  });

  it("rejects duplicate unresolved reports", async () => {
    prismaMock.socialReport.findFirst.mockResolvedValue({
      id: "existing-report",
    });

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
    });

    expect(result).toEqual({
      success: false,
      error: "You have already submitted a report for this content.",
    });

    expect(prismaMock.socialReport.create).not.toHaveBeenCalled();
  });

  it("trims report details and stores empty details as null", async () => {
    await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "OTHER",
      details: "   ",
    });

    expect(prismaMock.socialReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          details: null,
        }),
      }),
    );
  });

  it("handles database errors without exposing internal details", async () => {
    prismaMock.socialReport.create.mockRejectedValue(
      new Error("Database connection failure"),
    );

    const result = await createSocialReport({
      targetType: "POST",
      targetId: "post-123",
      reason: "SPAM",
    });

    expect(result).toEqual({
      success: false,
      error: "Unable to submit your report. Please try again.",
    });
  });
});
