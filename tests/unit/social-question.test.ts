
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
      socialAnswer: {
        findFirst: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      socialAnswerMedia: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
      uploadedMedia: {
        findMany: vi.fn(),
        updateMany: vi.fn(),
      },
      socialQuestion: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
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
  evaluateSocialParticipationEligibility: vi.fn(() => ({ allowed: true })),
  getSocialParticipationError: vi.fn(() => null),
}));

vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: { status: "PUBLISHED", visibility: "PUBLIC" },
  visibleSocialPostWhere: vi.fn((viewerId: string) => ({
    status: "PUBLISHED",
    authorId: { not: viewerId },
  })),
}));

vi.mock("@/lib/social/feed", () => ({
  getSocialFeedViewer: vi.fn(),
}));

import { getSocialFeedViewer } from "@/lib/social/feed";

import {
  acceptSocialAnswer,
  createSocialAnswer,
  deleteSocialAnswer,
  updateSocialAnswer,
  getSocialQuestion,
} from "@/app/actions/social-question";

const session = { user: { id: "learner-123" } };

const eligibleUser = {
  id: "learner-123",
  status: "Active",
  emailVerified: true,
  socialProfile: { status: "ACTIVE" },
};

function configureTransactionMock() {
  prismaMock.$transaction.mockImplementation(
    async (
      callback: (tx: typeof prismaMock) => Promise<unknown>,
    ) => callback(prismaMock),
  );
}

function setupDefaults() {
  vi.mocked(getSocialFeedViewer).mockResolvedValue({
    id: "learner-123",
    canParticipate: true,
  } as Awaited<ReturnType<typeof getSocialFeedViewer>>);
  headersMock.mockResolvedValue(new Headers());
  authMock.api.getSession.mockResolvedValue(session);
  prismaMock.user.findUnique.mockResolvedValue(eligibleUser);

  prismaMock.socialAnswer.findFirst.mockResolvedValue({
    id: "answer-123",
    questionId: "question-123",
    authorId: "learner-123",
    question: {
      status: "OPEN",
      acceptedAnswerId: null,
    },
  });

  prismaMock.socialAnswer.create.mockResolvedValue({
    id: "answer-123",
    questionId: "question-123",
  });

  prismaMock.socialAnswer.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialAnswerMedia.findMany.mockResolvedValue([]);
  prismaMock.socialAnswerMedia.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.socialAnswerMedia.createMany.mockResolvedValue({ count: 0 });

prismaMock.uploadedMedia.findMany.mockResolvedValue([]);
prismaMock.uploadedMedia.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.socialQuestion.findFirst.mockResolvedValue({
    id: "question-123",
  });

  prismaMock.socialQuestion.findUnique.mockResolvedValue({
    status: "RESOLVED",
    acceptedAnswerId: "answer-123",
  });

  prismaMock.socialQuestion.updateMany.mockResolvedValue({ count: 1 });

  configureTransactionMock();
}

describe("social question answer concurrency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaults();
  });

  it("removes an accepted answer and reopens the resolved question", async () => {
    const result = await deleteSocialAnswer("answer-123");

    expect(result).toEqual({ success: true });

    expect(prismaMock.socialAnswer.updateMany).toHaveBeenCalledWith({
      where: {
        id: "answer-123",
        authorId: "learner-123",
        status: "VISIBLE",
      },
      data: { status: "REMOVED" },
    });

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

    expect(prismaMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: "Serializable" }),
    );
  });

  it("does not reopen a question when the removed answer is no longer accepted", async () => {
    prismaMock.socialQuestion.findUnique.mockResolvedValue({
      status: "OPEN",
      acceptedAnswerId: null,
    });

    const result = await deleteSocialAnswer("answer-123");

    expect(result).toEqual({ success: true });
    expect(prismaMock.socialQuestion.updateMany).not.toHaveBeenCalled();
  });

  it("does not detach images when conditional answer removal fails", async () => {
      prismaMock.socialAnswer.updateMany.mockResolvedValue({ count: 0 });

      const result = await deleteSocialAnswer("answer-123");

      expect(result).toEqual({
        success: false,
        error: "This answer has already changed.",
      });

      // No image attachment should be inspected or deleted.
      expect(prismaMock.socialAnswerMedia.findMany).not.toHaveBeenCalled();
      expect(prismaMock.socialAnswerMedia.deleteMany).not.toHaveBeenCalled();

      // The uploaded image must not be released.
      expect(prismaMock.uploadedMedia.updateMany).not.toHaveBeenCalled();

      // The question must not be reopened.
      expect(prismaMock.socialQuestion.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.socialQuestion.updateMany).not.toHaveBeenCalled();
    });

  it("accepts an answer only while that answer remains visible", async () => {
    prismaMock.socialAnswer.findFirst.mockResolvedValue({
      id: "answer-123",
      questionId: "question-123",
      authorId: "answer-author-456",
      question: {
        status: "OPEN",
        acceptedAnswerId: null,
      },
    });

    const result = await acceptSocialAnswer("answer-123");

    expect(result).toEqual({ success: true });

    expect(prismaMock.socialQuestion.updateMany).toHaveBeenCalledWith({
      where: {
        id: "question-123",
        status: "OPEN",
        acceptedAnswerId: null,
        answers: {
          some: {
            id: "answer-123",
            status: "VISIBLE",
          },
        },
      },
      data: {
        acceptedAnswerId: "answer-123",
        status: "RESOLVED",
      },
    });

    expect(prismaMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: "Serializable" }),
    );
  });

  it("rejects acceptance by someone who is not the question author", async () => {
    authMock.api.getSession.mockResolvedValue({
      user: { id: "another-user-456" },
    });
    prismaMock.user.findUnique.mockResolvedValue({
      ...eligibleUser,
      id: "another-user-456",
    });
    prismaMock.socialAnswer.findFirst.mockResolvedValue(null);

    const result = await acceptSocialAnswer("answer-123");

    expect(result).toEqual({
      success: false,
      error: "Only the question author can accept another member's visible answer.",
    });

    const answerQuery = prismaMock.socialAnswer.findFirst.mock.calls[0][0];

    expect(answerQuery.where.authorId).toEqual({
      not: "another-user-456",
    });
    expect(answerQuery.where.question.is.post.is).toMatchObject({
      status: "PUBLISHED",
      authorId: { not: "another-user-456" },
    });

    expect(prismaMock.socialQuestion.updateMany).not.toHaveBeenCalled();
  });

  it("rejects hidden or removed answers", async () => {
    prismaMock.socialAnswer.findFirst.mockResolvedValue(null);

    const result = await acceptSocialAnswer("answer-123");

    expect(result).toEqual({
      success: false,
      error: "Only the question author can accept another member's visible answer.",
    });

    expect(prismaMock.socialAnswer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "VISIBLE",
        }),
      }),
    );

    expect(prismaMock.socialQuestion.updateMany).not.toHaveBeenCalled();
  });

  it("rejects acceptance when the conditional update detects a changed answer", async () => {
    prismaMock.socialQuestion.updateMany.mockResolvedValue({ count: 0 });

    const result = await acceptSocialAnswer("answer-123");

    expect(result).toEqual({
      success: false,
      error:
        "The question changed before the answer could be accepted. Refresh and try again.",
    });
  });

  it("returns a refresh message when answer acceptance hits a serialization conflict", async () => {
    prismaMock.$transaction.mockRejectedValue({ code: "P2034" });

    const result = await acceptSocialAnswer("answer-123");

    expect(result).toEqual({
      success: false,
      error: "The question changed at the same time. Refresh and try again.",
    });
  });

  it("returns a refresh message when answer removal hits a serialization conflict", async () => {
    prismaMock.$transaction.mockRejectedValue({ code: "P2034" });

    const result = await deleteSocialAnswer("answer-123");

    expect(result).toEqual({
      success: false,
      error: "The question changed at the same time. Refresh and try again.",
    });
  });
});

describe("social answer image lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaults();
  });

  it("creates an answer and attaches valid uploaded images", async () => {
    prismaMock.uploadedMedia.findMany.mockResolvedValue([
      { id: "media-1" },
      { id: "media-2" },
    ]);

    // Two images must both be successfully reserved.
    prismaMock.uploadedMedia.updateMany.mockResolvedValue({ count: 2 });

    prismaMock.socialAnswer.create.mockResolvedValue({
      id: "answer-123",
      questionId: "question-123",
    });

    const result = await createSocialAnswer({
      questionId: "question-123",
      content: "Here is my answer.",
      mediaIds: ["media-1", "media-2"],
    });

    expect(result).toEqual({
      success: true,
      answer: {
        id: "answer-123",
        questionId: "question-123",
      },
    });

    expect(prismaMock.uploadedMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["media-1", "media-2"] },
          uploaderId: "learner-123",
          purpose: "SOCIAL_ANSWER",
          type: "IMAGE",
          status: "UPLOADED",
        }),
        data: { status: "ATTACHED" },
      }),
    );

    expect(prismaMock.socialAnswerMedia.createMany).toHaveBeenCalledWith({
      data: [
        {
          answerId: "answer-123",
          mediaId: "media-1",
          position: 0,
        },
        {
          answerId: "answer-123",
          mediaId: "media-2",
          position: 1,
        },
      ],
    });
  });

  it("rejects more than four images", async () => {
    const result = await createSocialAnswer({
      questionId: "question-123",
      content: "Here is my answer.",
      mediaIds: [
        "media-1",
        "media-2",
        "media-3",
        "media-4",
        "media-5",
      ],
    });

    expect(result.success).toBe(false);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.socialAnswer.create).not.toHaveBeenCalled();
  });

  it("rejects an image that does not belong to the current user", async () => {
    prismaMock.uploadedMedia.findMany.mockResolvedValue([]);

    const result = await createSocialAnswer({
      questionId: "question-123",
      content: "Here is my answer.",
      mediaIds: ["another-users-image"],
    });

    expect(result).toEqual({
      success: false,
      error:
        "One or more selected images are unavailable or invalid. Please upload them again.",
    });

    expect(prismaMock.socialAnswerMedia.createMany).not.toHaveBeenCalled();
  });

  it("rejects images that fail the MIME and size eligibility query", async () => {
    prismaMock.uploadedMedia.findMany.mockResolvedValue([]);

    const result = await createSocialAnswer({
      questionId: "question-123",
      content: "Here is my answer.",
      mediaIds: ["invalid-image"],
    });

    expect(result.success).toBe(false);

    expect(prismaMock.uploadedMedia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          uploaderId: "learner-123",
          purpose: "SOCIAL_ANSWER",
          type: "IMAGE",
          status: "UPLOADED",
          mimeType: {
            in: [
              "image/jpeg",
              "image/png",
              "image/webp",
              "image/avif",
            ],
          },
          sizeBytes: {
            lte: BigInt(10 * 1024 * 1024),
          },
        }),
      }),
    );
  });

  it("releases an image when its answer attachment is removed", async () => {
    prismaMock.socialAnswerMedia.findMany
      .mockResolvedValueOnce([{ mediaId: "media-1" }])
      .mockResolvedValueOnce([]);

    const result = await deleteSocialAnswer("answer-123");

    expect(result).toEqual({ success: true });

    expect(prismaMock.socialAnswerMedia.deleteMany).toHaveBeenCalledWith({
      where: { answerId: "answer-123" },
    });

    expect(prismaMock.uploadedMedia.updateMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["media-1"] },
        uploaderId: "learner-123",
        purpose: "SOCIAL_ANSWER",
        status: "ATTACHED",
      },
      data: { status: "UPLOADED" },
    });
  });

  it("does not release an image that is still attached to another answer", async () => {
    prismaMock.socialAnswerMedia.findMany
      .mockResolvedValueOnce([{ mediaId: "shared-media" }])
      .mockResolvedValueOnce([{ mediaId: "shared-media" }]);

    const result = await deleteSocialAnswer("answer-123");

    expect(result).toEqual({ success: true });

    expect(prismaMock.uploadedMedia.updateMany).not.toHaveBeenCalled();
  });

  it("replaces existing images when an answer is edited", async () => {
    prismaMock.socialAnswer.findFirst.mockResolvedValue({
      id: "answer-123",
      questionId: "question-123",
      authorId: "learner-123",
      question: {
        status: "OPEN",
        acceptedAnswerId: null,
      },
    });

    prismaMock.socialAnswerMedia.findMany
      .mockResolvedValueOnce([{ mediaId: "old-media" }])
      .mockResolvedValueOnce([]);

    prismaMock.uploadedMedia.findMany.mockResolvedValue([
      { id: "new-media" },
    ]);

    // One old attachment is released and one new image is reserved.
    prismaMock.uploadedMedia.updateMany.mockResolvedValue({ count: 1 });

    const result = await updateSocialAnswer({
      answerId: "answer-123",
      content: "Updated answer.",
      mediaIds: ["new-media"],
    });

    expect(result).toEqual({
      success: true,
      answerId: "answer-123",
    });

    expect(prismaMock.uploadedMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["old-media"] },
          status: "ATTACHED",
        }),
        data: { status: "UPLOADED" },
      }),
    );

    expect(prismaMock.socialAnswerMedia.createMany).toHaveBeenCalledWith({
      data: [
        {
          answerId: "answer-123",
          mediaId: "new-media",
          position: 0,
        },
      ],
    });
  });

  it("retains existing attachments when an older client omits mediaIds", async () => {
    prismaMock.socialAnswer.findFirst.mockResolvedValue({
      id: "answer-123",
      questionId: "question-123",
      authorId: "learner-123",
      question: {
        status: "OPEN",
        acceptedAnswerId: null,
      },
    });

    const result = await updateSocialAnswer({
      answerId: "answer-123",
      content: "Updated answer without changing images.",
    });

    expect(result).toEqual({
      success: true,
      answerId: "answer-123",
    });

   // Reading existing attachments is allowed.
// Omitting mediaIds must leave existing attachments untouched.
expect(prismaMock.socialAnswerMedia.findMany).not.toHaveBeenCalled();
expect(prismaMock.socialAnswerMedia.deleteMany).not.toHaveBeenCalled();
expect(prismaMock.socialAnswerMedia.createMany).not.toHaveBeenCalled();
expect(prismaMock.uploadedMedia.updateMany).not.toHaveBeenCalled();
  });
});


function privateProfileAuthor(
  id: string,
  socialFollowsReceived: { id: string }[] = [],
) {
  return {
    id,
    name: "Private Author Name",
    imageUrl: "https://example.com/private-avatar.png",
    socialProfile: {
      username: "privateauthor",
      displayName: "Private Display Name",
      isPrivate: true,
    },
    socialFollowsReceived,
  };
}

function questionWithAuthors(
  postAuthor: ReturnType<typeof privateProfileAuthor>,
  answerAuthor: ReturnType<typeof privateProfileAuthor> = privateProfileAuthor("answer-author"),
) {
  return {
    id: "question-123",
    category: "MATHEMATICS",
    status: "OPEN",
    acceptedAnswerId: null,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
    post: {
      id: "post-123",
      authorId: postAuthor.id,
      content: "A public question",
      visibility: "PUBLIC",
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
      author: postAuthor,
    },
    answers: [
      {
        id: "answer-123",
        content: "A visible answer",
        status: "VISIBLE",
        media: [],
        _count: { reactions: 0 },
        reactions: [],
        createdAt: new Date("2026-12-01T11:00:00.000Z"),
        updatedAt: new Date("2026-12-01T11:00:00.000Z"),
        authorId: answerAuthor.id,
        author: answerAuthor,
      },
    ],
  };
}

describe("social question profile visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaults();
  });

  it("shows private-profile identity to a guest while keeping public question and answer visibility", async () => {
    // This action only reads id and canParticipate from the viewer. Keep the
    // guest fixture intentionally minimal while crossing the complete return
    // type through unknown (a direct assertion is rejected because id is null).
    vi.mocked(getSocialFeedViewer).mockResolvedValue({
      id: null,
      canParticipate: false,
    } as unknown as Awaited<ReturnType<typeof getSocialFeedViewer>>);

    prismaMock.socialQuestion.findFirst.mockResolvedValue(
      questionWithAuthors(
        privateProfileAuthor("post-author"),
        privateProfileAuthor("answer-author"),
      ) as never,
    );

    const result = await getSocialQuestion("question-123");

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.question.post.content).toBe("A public question");
    expect(result.question.answers).toHaveLength(1);

    for (const author of [
      result.question.post.author,
      result.question.answers[0].author,
    ]) {
      expect(author.id).toBeTruthy();
      expect(author.name).toBe("Private Author Name");
      expect(author.imageUrl).toBe("https://example.com/private-avatar.png");
      expect(author.socialProfile).toEqual({
        username: "privateauthor",
        displayName: "Private Display Name",
      });
    }

    expect(prismaMock.socialQuestion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          post: { is: { status: "PUBLISHED", visibility: "PUBLIC" } },
        }),
      }),
    );
  });

  it("shows private-profile identity to an eligible non-follower", async () => {
    vi.mocked(getSocialFeedViewer).mockResolvedValue({
      id: "viewer-456",
      canParticipate: true,
    } as Awaited<ReturnType<typeof getSocialFeedViewer>>);

    prismaMock.socialQuestion.findFirst.mockResolvedValue(
      questionWithAuthors(
        privateProfileAuthor("post-author"),
        privateProfileAuthor("answer-author"),
      ) as never,
    );

    const result = await getSocialQuestion("question-123");

    expect(result.success).toBe(true);
    if (!result.success) return;

    for (const author of [
      result.question.post.author,
      result.question.answers[0].author,
    ]) {
      expect(author).toMatchObject({
        name: "Private Author Name",
        imageUrl: "https://example.com/private-avatar.png",
        socialProfile: {
          username: "privateauthor",
          displayName: "Private Display Name",
        },
      });
    }
  });

  it("shows private profile details to an accepted follower", async () => {
    vi.mocked(getSocialFeedViewer).mockResolvedValue({
      id: "viewer-456",
      canParticipate: true,
    } as Awaited<ReturnType<typeof getSocialFeedViewer>>);

    prismaMock.socialQuestion.findFirst.mockResolvedValue(
      questionWithAuthors(
        privateProfileAuthor("post-author", [{ id: "follow-post" }]),
        privateProfileAuthor("answer-author", [{ id: "follow-answer" }]),
      ) as never,
    );

    const result = await getSocialQuestion("question-123");

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.question.post.author).toMatchObject({
      id: "post-author",
      name: "Private Author Name",
      imageUrl: "https://example.com/private-avatar.png",
      socialProfile: {
        username: "privateauthor",
        displayName: "Private Display Name",
      },
    });
    expect(result.question.answers[0].author.socialProfile?.username).toBe(
      "privateauthor",
    );
  });

  it("shows private-profile identity to the profile owner and other authors", async () => {
    vi.mocked(getSocialFeedViewer).mockResolvedValue({
      id: "post-author",
      canParticipate: true,
    } as Awaited<ReturnType<typeof getSocialFeedViewer>>);

    prismaMock.socialQuestion.findFirst.mockResolvedValue(
      questionWithAuthors(
        privateProfileAuthor("post-author"),
        privateProfileAuthor("answer-author"),
      ) as never,
    );

    const result = await getSocialQuestion("question-123");

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.question.post.author.name).toBe("Private Author Name");
    expect(result.question.post.author.socialProfile?.username).toBe(
      "privateauthor",
    );
    expect(result.question.answers[0].author.socialProfile).toEqual({
      username: "privateauthor",
      displayName: "Private Display Name",
    });
  });

  it("shows identity details for public profiles as well", async () => {
    const publicAuthor = {
      ...privateProfileAuthor("public-author"),
      socialProfile: {
        username: "publicauthor",
        displayName: "Public Display Name",
        isPrivate: false,
      },
    };

    prismaMock.socialQuestion.findFirst.mockResolvedValue(
      questionWithAuthors(publicAuthor, publicAuthor) as never,
    );

    const result = await getSocialQuestion("question-123");

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.question.post.author.socialProfile?.username).toBe(
      "publicauthor",
    );
    expect(result.question.answers[0].author.name).toBe("Private Author Name");
  });
});
