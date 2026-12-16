
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  prismaMock,
  headersMock,
  revalidatePathMock,
  eligibilityMock,
  authorizationErrorMock,
} = vi.hoisted(() => ({
  authMock: {
    api: {
      getSession: vi.fn(),
    },
  },
  headersMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  eligibilityMock: vi.fn(),
  authorizationErrorMock: vi.fn(),
  prismaMock: {
    user: {
      findUnique: vi.fn(),
    },
    socialAnswer: {
      findFirst: vi.fn(),
    },
    socialAnswerReaction: {
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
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

vi.mock("@/lib/social/authorization-policy", () => ({
  evaluateSocialParticipationEligibility: eligibilityMock,
  getSocialParticipationError: authorizationErrorMock,
}));

vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: {
    status: "PUBLISHED",
    visibility: "PUBLIC",
  },
  visibleSocialPostWhere: vi.fn((viewerId: string) => ({
    status: "PUBLISHED",
    authorId: { not: viewerId },
  })),
}));

import {
  toggleSocialAnswerHelpful,
} from "@/app/actions/social-question";

const session = {
  user: {
    id: "learner-123",
  },
};

const eligibleUser = {
  id: "learner-123",
  status: "Active",
  emailVerified: true,
  socialProfile: {
    status: "ACTIVE",
  },
};

const availableAnswer = {
  id: "answer-123",
  question: {
    post: {
      id: "post-123",
    },
  },
};

function configureTransactionMock() {
  prismaMock.$transaction.mockImplementation(
    async (
      callback: (tx: typeof prismaMock) => Promise<unknown>,
    ) => callback(prismaMock),
  );
}

function setupDefaults() {
  headersMock.mockResolvedValue(new Headers());

  authMock.api.getSession.mockResolvedValue(session);

  eligibilityMock.mockReturnValue({
    eligible: true,
  });

  authorizationErrorMock.mockReturnValue(null);

  prismaMock.user.findUnique.mockResolvedValue(eligibleUser);

  prismaMock.socialAnswer.findFirst.mockResolvedValue(
    availableAnswer,
  );

  prismaMock.socialAnswerReaction.findUnique.mockResolvedValue(
    null,
  );

  prismaMock.socialAnswerReaction.create.mockResolvedValue({
    id: "reaction-123",
  });

  prismaMock.socialAnswerReaction.delete.mockResolvedValue({
    id: "reaction-123",
  });

  configureTransactionMock();
}

describe("toggleSocialAnswerHelpful", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaults();
  });

  it("rejects unauthenticated users", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: false,
      error: "Please sign in to mark an answer helpful.",
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid answer IDs", async () => {
    const result =
      await toggleSocialAnswerHelpful(null);

    expect(result).toEqual({
      success: false,
      error: "Invalid answer.",
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects users who fail participation authorization", async () => {
    authorizationErrorMock.mockReturnValue(
      "Your account cannot participate.",
    );

    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: false,
      error: "Your account cannot participate.",
    });

    expect(prismaMock.socialAnswer.findFirst)
      .not.toHaveBeenCalled();

    expect(prismaMock.socialAnswerReaction.create)
      .not.toHaveBeenCalled();
  });

  it("rejects users whose account cannot be found", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: false,
      error: "Your account could not be found.",
    });

    expect(prismaMock.socialAnswer.findFirst)
      .not.toHaveBeenCalled();
  });

  it("rejects unavailable answers", async () => {
    prismaMock.socialAnswer.findFirst.mockResolvedValue(null);

    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: false,
      error: "This answer is unavailable.",
    });

    expect(prismaMock.socialAnswerReaction.findUnique)
      .not.toHaveBeenCalled();

    expect(prismaMock.socialAnswerReaction.create)
      .not.toHaveBeenCalled();
  });

  it("creates a Helpful reaction when one does not exist", async () => {
    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: true,
      helpful: true,
    });

    expect(prismaMock.socialAnswerReaction.findUnique)
      .toHaveBeenCalledWith({
        where: {
          answerId_userId: {
            answerId: "answer-123",
            userId: "learner-123",
          },
        },
        select: {
          id: true,
        },
      });

    expect(prismaMock.socialAnswerReaction.create)
      .toHaveBeenCalledWith({
        data: {
          answerId: "answer-123",
          userId: "learner-123",
        },
      });

    expect(prismaMock.socialAnswerReaction.delete)
      .not.toHaveBeenCalled();

    expect(revalidatePathMock).toHaveBeenCalledWith("/");
  });

  it("removes an existing Helpful reaction when toggled again", async () => {
    prismaMock.socialAnswerReaction.findUnique.mockResolvedValue({
      id: "reaction-123",
    });

    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: true,
      helpful: false,
    });

    expect(prismaMock.socialAnswerReaction.delete)
      .toHaveBeenCalledWith({
        where: {
          id: "reaction-123",
        },
      });

    expect(prismaMock.socialAnswerReaction.create)
      .not.toHaveBeenCalled();

    expect(revalidatePathMock).toHaveBeenCalledWith("/");
  });

  it("uses the serializable transaction isolation level", async () => {
    await toggleSocialAnswerHelpful("answer-123");

    expect(prismaMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      {
        isolationLevel: "Serializable",
      },
    );
  });

  it("only finds answers visible to the current user", async () => {
    await toggleSocialAnswerHelpful("answer-123");

    expect(prismaMock.socialAnswer.findFirst)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "answer-123",
            status: "VISIBLE",
            authorId: {
              not: "learner-123",
            },
            author: {
              is: expect.objectContaining({
                status: "Active",
                socialProfile: {
                  is: {
                    status: "ACTIVE",
                  },
                },
              }),
            },
          }),
        }),
      );
  });

  it.each(["P2034", "P2002"])(
    "handles Prisma conflict error %s",
    async (code) => {
      prismaMock.$transaction.mockRejectedValue({
        code,
      });

      const result =
        await toggleSocialAnswerHelpful("answer-123");

      expect(result).toEqual({
        success: false,
        error:
          "Your reaction changed at the same time. Refresh and try again.",
      });

      expect(revalidatePathMock).not.toHaveBeenCalled();
    },
  );

  it("handles unexpected database errors", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    prismaMock.$transaction.mockRejectedValue(
      new Error("Database unavailable"),
    );

    const result =
      await toggleSocialAnswerHelpful("answer-123");

    expect(result).toEqual({
      success: false,
      error: "Unable to update your reaction. Please try again.",
    });

    expect(revalidatePathMock).not.toHaveBeenCalled();

    consoleError.mockRestore();
  });

  it("does not revalidate the feed when the operation is unsuccessful", async () => {
    prismaMock.socialAnswer.findFirst.mockResolvedValue(null);

    await toggleSocialAnswerHelpful("answer-123");

    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
