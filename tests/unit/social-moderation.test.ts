
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, headersMock, revalidatePathMock } =
  vi.hoisted(() => ({
    authMock: {
      api: {
        getSession: vi.fn(),
      },
    },
    headersMock: vi.fn(),
    revalidatePathMock: vi.fn(),
    prismaMock: {
      user: {
        findUnique: vi.fn(),
      },
      socialReport: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialProfile: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialPost: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialComment: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialAnswer: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialQuestion: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialStory: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      socialModerationAction: {
        findFirst: vi.fn(),
        create: vi.fn(),
      },
      $transaction: vi.fn(),
    },
  }));

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("next/headers", () => ({
  headers: headersMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

import { moderateSocialReport } from "@/app/actions/social-moderation";

const session = {
  user: {
    id: "admin-123",
  },
};

const administrator = {
  id: "admin-123",
  role: "ADMIN",
  status: "Active",
  emailVerified: true,
};

const openPostReport = {
  id: "report-123",
  targetType: "POST",
  targetId: "post-123",
  reporterId: "reporter-123",
  reviewerId: null,
  reason: "SPAM",
  details: "Reported as spam.",
  status: "OPEN",
  reviewedAt: null,
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  updatedAt: new Date("2026-12-01T10:00:00.000Z"),
};

function configureTransactionMock() {
  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
      callback(prismaMock),
  );
}

function setupDefaults() {
  headersMock.mockResolvedValue(new Headers());
  authMock.api.getSession.mockResolvedValue(session);
  prismaMock.user.findUnique.mockResolvedValue(administrator);

  prismaMock.socialReport.findUnique.mockResolvedValue(openPostReport);
  prismaMock.socialReport.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialProfile.findUnique.mockResolvedValue({
    id: "profile-123",
    status: "ACTIVE",
  });
  prismaMock.socialProfile.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialPost.findUnique.mockResolvedValue({
    id: "post-123",
    status: "PUBLISHED",
  });
  prismaMock.socialPost.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialComment.findUnique.mockResolvedValue({
    id: "comment-123",
    status: "VISIBLE",
  });
  prismaMock.socialComment.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialQuestion.findUnique.mockResolvedValue({
    status: "OPEN",
    acceptedAnswerId: null,
  });
  prismaMock.socialQuestion.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialStory.findUnique.mockResolvedValue({
    status: "ACTIVE",
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  prismaMock.socialStory.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialModerationAction.findFirst.mockResolvedValue(null);
  prismaMock.socialModerationAction.create.mockResolvedValue({
    id: "moderation-action-123",
  });

 configureTransactionMock();
}

describe("social moderation actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaults();
  });

  it("rejects requests without an authenticated administrator", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    await expect(
      moderateSocialReport({
        reportId: "report-123",
        action: "WARNING",
        reason: "Repeated spam.",
      }),
    ).rejects.toThrow("Please sign in again.");

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a user who is not an administrator", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...administrator,
      role: "LEARNER",
    });

    await expect(
      moderateSocialReport({
        reportId: "report-123",
        action: "WARNING",
        reason: "Repeated spam.",
      }),
    ).rejects.toThrow("Verified administrator access is required.");

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an administrator whose account is suspended", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...administrator,
      status: "Suspended",
    });

    await expect(
      moderateSocialReport({
        reportId: "report-123",
        action: "WARNING",
        reason: "Repeated spam.",
      }),
    ).rejects.toThrow("Verified administrator access is required.");

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an administrator with an unverified email", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...administrator,
      emailVerified: false,
    });

    await expect(
      moderateSocialReport({
        reportId: "report-123",
        action: "WARNING",
        reason: "Repeated spam.",
      }),
    ).rejects.toThrow("Verified administrator access is required.");

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid moderation actions", async () => {
    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "DELETE_EVERYTHING",
      reason: "Invalid action.",
    });

    expect(result).toEqual({
      success: false,
      error: "Invalid moderation request.",
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects removal without a moderation reason", async () => {
    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "",
    });

    expect(result).toEqual({
      success: false,
      error: "Please provide a moderation reason.",
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("moves a report to under review without changing the target", async () => {
    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REVIEW",
    });

    expect(result).toEqual({
      success: true,
      message: "Report moved to review.",
    });

    expect(prismaMock.socialReport.updateMany).toHaveBeenCalledWith({
      where: {
        id: "report-123",
        status: "OPEN",
      },
      data: {
        status: "UNDER_REVIEW",
        reviewerId: "admin-123",
        reviewedAt: null,
      },
    });

    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
    expect(prismaMock.socialPost.updateMany).not.toHaveBeenCalled();
  });

  it("dismisses a report without requiring a reason", async () => {
    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "DISMISS",
    });

    expect(result).toEqual({
      success: true,
      message: "Report dismissed.",
    });

    expect(prismaMock.socialReport.updateMany).toHaveBeenCalledWith({
      where: {
        id: "report-123",
        status: "OPEN",
      },
      data: {
        status: "DISMISSED",
        reviewerId: "admin-123",
        reviewedAt: expect.any(Date),
      },
    });

    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("records an internal warning without changing the reported target", async () => {
    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "WARNING",
      reason: "Repeated spam activity.",
    });

    expect(result).toEqual({
      success: true,
      message: "Moderation action recorded.",
    });

    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: {
        moderatorId: "admin-123",
        targetType: "POST",
        targetId: "post-123",
        action: "WARNING",
        reason: "Repeated spam activity.",
        metadata: {
          reportId: "report-123",
        },
      },
    });

    expect(prismaMock.socialPost.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.socialReport.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "ACTIONED",
          reviewerId: "admin-123",
        }),
      }),
    );
  });

  it("removes a published post and records its previous state", async () => {
    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "The post violates the community rules.",
    });

    expect(result.success).toBe(true);

    expect(prismaMock.socialPost.updateMany).toHaveBeenCalledWith({
      where: {
        id: "post-123",
        status: "PUBLISHED",
      },
      data: {
        status: "REMOVED",
      },
    });

    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        moderatorId: "admin-123",
        targetType: "POST",
        targetId: "post-123",
        action: "CONTENT_REMOVED",
        reason: "The post violates the community rules.",
        metadata: {
          reportId: "report-123",
          previousStatus: "PUBLISHED",
        },
      }),
    });
  });

  it("does not remove a post that is no longer published", async () => {
    prismaMock.socialPost.findUnique.mockResolvedValue({
      id: "post-123",
      status: "REMOVED",
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "Violates community rules.",
    });

    expect(result).toEqual({
      success: false,
      error: "The post is no longer in a removable state.",
    });

    expect(prismaMock.socialPost.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("restricts a social profile without changing the platform user account", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "PROFILE",
      targetId: "profile-123",
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTRICT",
      reason: "Repeated community guideline violations.",
    });

    expect(result.success).toBe(true);

    expect(prismaMock.socialProfile.updateMany).toHaveBeenCalledWith({
      where: {
        id: "profile-123",
        status: "ACTIVE",
      },
      data: {
        status: "RESTRICTED",
      },
    });

    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetType: "PROFILE",
        targetId: "profile-123",
        action: "ACCOUNT_RESTRICTED",
        metadata: {
          reportId: "report-123",
          previousStatus: "ACTIVE",
          appliedStatus: "RESTRICTED",
        },
      }),
    });

  });

  it("rejects actions against reports that have already been dismissed", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      status: "DISMISSED",
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "WARNING",
      reason: "Repeated spam.",
    });

    expect(result).toEqual({
      success: false,
      error: "This report has already been closed.",
    });

    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("rejects restoration when the original action belongs to another report", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      status: "ACTIONED",
    });

    prismaMock.socialModerationAction.findFirst.mockResolvedValue({
      action: "CONTENT_REMOVED",
      metadata: {
        reportId: "different-report",
        previousStatus: "PUBLISHED",
      },
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTORE",
    });

    expect(result).toEqual({
      success: false,
      error: "This moderation record belongs to a different report.",
    });

    expect(prismaMock.socialPost.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("restores a removed post only from its matching moderation record", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      status: "ACTIONED",
    });

    prismaMock.socialModerationAction.findFirst.mockResolvedValue({
      action: "CONTENT_REMOVED",
      metadata: {
        reportId: "report-123",
        previousStatus: "PUBLISHED",
      },
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTORE",
    });

    expect(result).toEqual({
      success: true,
      message: "The original state was safely restored.",
    });

    expect(prismaMock.socialPost.updateMany).toHaveBeenCalledWith({
      where: {
        id: "post-123",
        status: "REMOVED",
      },
      data: {
        status: "PUBLISHED",
      },
    });

    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "CONTENT_RESTORED",
        metadata: {
          reportId: "report-123",
          restoredFrom: "REMOVED",
          restoredTo: "PUBLISHED",
        },
      }),
    });
  });

  it("rejects a concurrent report update instead of silently succeeding", async () => {
    // The first updateMany is the target update. The second is the
    // compare-and-set update of the report itself.
    prismaMock.socialPost.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.socialReport.updateMany
      .mockResolvedValueOnce({ count: 0 });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "Violates community rules.",
    });

    expect(result).toEqual({
      success: false,
      error:
        "This report was updated by another administrator. Refresh and try again.",
    });

    expect(prismaMock.socialModerationAction.create).toHaveBeenCalled();
  });

  it("removes a visible answer and records its previous state", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "ANSWER",
      targetId: "answer-123",
    });
    prismaMock.socialAnswer.findUnique.mockResolvedValue({
      status: "VISIBLE",
      questionId: "question-123",
    });
    prismaMock.socialQuestion.findUnique.mockResolvedValue({
      status: "OPEN",
      acceptedAnswerId: null,
    });
    prismaMock.socialAnswer.updateMany.mockResolvedValue({ count: 1 });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "The answer violates the community rules.",
    });

    expect(result).toEqual({
      success: true,
      message: "Moderation action recorded.",
    });
    expect(prismaMock.socialAnswer.updateMany).toHaveBeenCalledWith({
      where: { id: "answer-123", status: "VISIBLE" },
      data: { status: "REMOVED" },
    });
    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetType: "ANSWER",
        targetId: "answer-123",
        action: "CONTENT_REMOVED",
        metadata: {
          reportId: "report-123",
          previousStatus: "VISIBLE",
        },
      }),
    });
  });

  it("reopens a question when moderation removes its accepted answer", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "ANSWER",
      targetId: "answer-123",
    });
    prismaMock.socialAnswer.findUnique.mockResolvedValue({
      status: "VISIBLE",
      questionId: "question-123",
    });
    prismaMock.socialQuestion.findUnique.mockResolvedValue({
      status: "RESOLVED",
      acceptedAnswerId: "answer-123",
    });
    prismaMock.socialAnswer.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.socialQuestion.updateMany.mockResolvedValue({ count: 1 });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "The accepted answer violates the community rules.",
    });

    expect(result.success).toBe(true);
    expect(prismaMock.socialQuestion.findUnique).toHaveBeenCalledWith({
      where: { id: "question-123" },
      select: { status: true, acceptedAnswerId: true },
    });
    expect(prismaMock.socialQuestion.updateMany).toHaveBeenCalledWith({
      where: {
        id: "question-123",
        status: "RESOLVED",
        acceptedAnswerId: "answer-123",
      },
      data: {
        acceptedAnswerId: null,
        status: "OPEN",
      },
    });
  });

  it("restores a removed answer without re-accepting it", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "ANSWER",
      targetId: "answer-123",
      status: "ACTIONED",
    });
    prismaMock.socialModerationAction.findFirst.mockResolvedValue({
      action: "CONTENT_REMOVED",
      metadata: {
        reportId: "report-123",
        previousStatus: "VISIBLE",
      },
    });
    prismaMock.socialAnswer.updateMany.mockResolvedValue({ count: 1 });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTORE",
    });

    expect(result).toEqual({
      success: true,
      message: "The original state was safely restored.",
    });
    expect(prismaMock.socialAnswer.updateMany).toHaveBeenCalledWith({
      where: { id: "answer-123", status: "REMOVED" },
      data: { status: "VISIBLE" },
    });
    expect(prismaMock.socialQuestion.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "CONTENT_RESTORED",
        targetType: "ANSWER",
        targetId: "answer-123",
        metadata: {
          reportId: "report-123",
          restoredFrom: "REMOVED",
          restoredTo: "VISIBLE",
        },
      }),
    });
  });


  it("removes an active unexpired Story and records its previous state", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "STORY",
      targetId: "story-123",
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "The Story violates the community rules.",
    });

    expect(result).toEqual({
      success: true,
      message: "Moderation action recorded.",
    });

    expect(prismaMock.socialStory.findUnique).toHaveBeenCalledWith({
      where: { id: "story-123" },
      select: { status: true, expiresAt: true },
    });
    expect(prismaMock.socialStory.updateMany).toHaveBeenCalledWith({
      where: {
        id: "story-123",
        status: "ACTIVE",
        expiresAt: { gt: expect.any(Date) },
      },
      data: { status: "REMOVED" },
    });
    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        moderatorId: "admin-123",
        targetType: "STORY",
        targetId: "story-123",
        action: "CONTENT_REMOVED",
        reason: "The Story violates the community rules.",
        metadata: {
          reportId: "report-123",
          previousStatus: "ACTIVE",
        },
      }),
    });
  });

  it("rejects removal of an expired Story without writing an audit action", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "STORY",
      targetId: "story-123",
    });
    prismaMock.socialStory.findUnique.mockResolvedValue({
      status: "ACTIVE",
      expiresAt: new Date("2020-01-01T00:00:00.000Z"),
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "Reported content.",
    });

    expect(result).toEqual({
      success: false,
      error: "The Story is no longer in a removable state.",
    });
    expect(prismaMock.socialStory.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("restores a removed Story only while its original 24-hour window remains active", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "STORY",
      targetId: "story-123",
      status: "ACTIONED",
    });
    prismaMock.socialModerationAction.findFirst.mockResolvedValue({
      action: "CONTENT_REMOVED",
      metadata: {
        reportId: "report-123",
        previousStatus: "ACTIVE",
      },
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTORE",
    });

    expect(result).toEqual({
      success: true,
      message: "The original state was safely restored.",
    });
    expect(prismaMock.socialStory.updateMany).toHaveBeenCalledWith({
      where: {
        id: "story-123",
        status: "REMOVED",
        expiresAt: { gt: expect.any(Date) },
      },
      data: { status: "ACTIVE" },
    });
    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        moderatorId: "admin-123",
        targetType: "STORY",
        targetId: "story-123",
        action: "CONTENT_RESTORED",
        metadata: {
          reportId: "report-123",
          restoredFrom: "REMOVED",
          restoredTo: "ACTIVE",
        },
      }),
    });
  });

  it("rejects restoration of a Story after its expiry time", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "STORY",
      targetId: "story-123",
      status: "ACTIONED",
    });
    prismaMock.socialModerationAction.findFirst.mockResolvedValue({
      action: "CONTENT_REMOVED",
      metadata: {
        reportId: "report-123",
        previousStatus: "ACTIVE",
      },
    });
    prismaMock.socialStory.updateMany.mockResolvedValue({ count: 0 });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTORE",
    });

    expect(result).toEqual({
      success: false,
      error:
        "The Story has expired, changed, or is no longer in the expected removed state.",
    });
    expect(prismaMock.socialStory.updateMany).toHaveBeenCalledWith({
      where: {
        id: "story-123",
        status: "REMOVED",
        expiresAt: { gt: expect.any(Date) },
      },
      data: { status: "ACTIVE" },
    });
    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("rejects Story restoration when the removal record belongs to another report", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "STORY",
      targetId: "story-123",
      status: "ACTIONED",
    });
    prismaMock.socialModerationAction.findFirst.mockResolvedValue({
      action: "CONTENT_REMOVED",
      metadata: {
        reportId: "different-report",
        previousStatus: "ACTIVE",
      },
    });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "RESTORE",
    });

    expect(result).toEqual({
      success: false,
      error: "This moderation record belongs to a different report.",
    });
    expect(prismaMock.socialStory.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });

  it("rejects a concurrent Story report update and records no committed success", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue({
      ...openPostReport,
      targetType: "STORY",
      targetId: "story-123",
    });
    prismaMock.socialStory.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.socialReport.updateMany.mockResolvedValueOnce({ count: 0 });

    const result = await moderateSocialReport({
      reportId: "report-123",
      action: "REMOVE",
      reason: "The Story violates the community rules.",
    });

    expect(result).toEqual({
      success: false,
      error:
        "This report was updated by another administrator. Refresh and try again.",
    });
    expect(prismaMock.socialStory.updateMany).toHaveBeenCalled();
    expect(prismaMock.socialModerationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetType: "STORY",
        targetId: "story-123",
        action: "CONTENT_REMOVED",
      }),
    });
  });

  it("returns a safe error when the report does not exist", async () => {
    prismaMock.socialReport.findUnique.mockResolvedValue(null);

    const result = await moderateSocialReport({
      reportId: "missing-report",
      action: "WARNING",
      reason: "Repeated spam.",
    });

    expect(result).toEqual({
      success: false,
      error: "This report no longer exists.",
    });

    expect(prismaMock.socialModerationAction.create).not.toHaveBeenCalled();
  });
});
