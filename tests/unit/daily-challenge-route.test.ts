
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authUserMock, prismaMock } = vi.hoisted(() => ({
  authUserMock: {
    getAuthenticatedUser: vi.fn(),
  },
  prismaMock: {
    studentProfile: {
      findUnique: vi.fn(),
    },
    dailyChallenge: {
      findFirst: vi.fn(),
    },
    dailyChallengeAttempt: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth/get-authenticated-user", () => ({
  getAuthenticatedUser: authUserMock.getAuthenticatedUser,
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

import {
  GET,
  POST,
} from "@/app/api/daily-challenge/route";

const learner = { id: "learner-123" };
const gradeLevel = "Grade 8";

function getTodayUtc() {
  const now = new Date();

  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
    ),
  );
}

function makeChallenge(overrides: Record<string, unknown> = {}) {
  return {
    id: "challenge-123",
    challengeDate: getTodayUtc(),
    gradeLevel,
    subject: "Mathematics",
    topic: "Algebra",
    difficulty: "MEDIUM",
    title: "Solve the equation",
    question: "What is x if 2x + 4 = 12?",
    options: ["2", "3", "4", "5"],
    correctAnswer: "4",
    hint: "Subtract 4 from both sides first.",
    explanation: "2x + 4 = 12, so 2x = 8 and x = 4.",
    points: 100,
    status: "PUBLISHED",
    publishedAt: new Date(),
    createdAt: new Date(),
    ...overrides,
  };
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/daily-challenge", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}


describe("Daily Challenge API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authUserMock.getAuthenticatedUser.mockResolvedValue(learner);

    prismaMock.studentProfile.findUnique.mockResolvedValue({
      gradeLevel,
    });

    prismaMock.dailyChallenge.findFirst.mockResolvedValue(
      makeChallenge(),
    );

    prismaMock.dailyChallengeAttempt.findUnique.mockResolvedValue(null);

    prismaMock.dailyChallengeAttempt.create.mockResolvedValue({
      id: "attempt-123",
    });
  });

  describe("GET /api/daily-challenge", () => {
    it("requires authentication", async () => {
      authUserMock.getAuthenticatedUser.mockResolvedValue(null);

      const response = await GET();

      expect(response.status).toBe(401);
      expect(prismaMock.studentProfile.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.dailyChallenge.findFirst).not.toHaveBeenCalled();
    });

    it("requires a learner grade", async () => {
      prismaMock.studentProfile.findUnique.mockResolvedValue({
        gradeLevel: null,
      });

      const response = await GET();

      expect(response.status).toBe(409);
      expect(prismaMock.dailyChallenge.findFirst).not.toHaveBeenCalled();
    });

    it("returns an empty challenge when none is published for today", async () => {
      prismaMock.dailyChallenge.findFirst.mockResolvedValue(null);

      const response = await GET();

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        challenge: null,
        message: "Your next daily challenge is being prepared.",
      });

      expect(prismaMock.dailyChallengeAttempt.findUnique).not.toHaveBeenCalled();
    });

    it("returns the published challenge without revealing its answer", async () => {
      const response = await GET();
      const body = await response.json();

      expect(response.status).toBe(200);

      expect(body.challenge).toEqual({
        id: "challenge-123",
        challengeDate: getTodayUtc().toISOString().slice(0, 10),
        gradeLevel: "Grade 8",
        subject: "Mathematics",
        topic: "Algebra",
        difficulty: "MEDIUM",
        title: "Solve the equation",
        question: "What is x if 2x + 4 = 12?",
        options: ["2", "3", "4", "5"],
        hint: "Subtract 4 from both sides first.",
        points: 100,
      });

      expect(body.challenge.correctAnswer).toBeUndefined();
      expect(body.challenge.explanation).toBeUndefined();
      expect(body.attempt).toBeNull();

      const query = prismaMock.dailyChallenge.findFirst.mock.calls[0][0];

      expect(query.where.gradeLevel).toBe(gradeLevel);
      expect(query.where.status).toBe("PUBLISHED");
      expect(query.where.challengeDate).toEqual(getTodayUtc());
    });

    it("returns the saved result and explanation after an attempt", async () => {
      const submittedAt = new Date("2026-12-09T10:00:00.000Z");

      prismaMock.dailyChallengeAttempt.findUnique.mockResolvedValue({
        isCorrect: true,
        score: 100,
        submittedAt,
      });

      const response = await GET();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.attempt).toEqual({
        isCorrect: true,
        score: 100,
        submittedAt: submittedAt.toISOString(),
        correctAnswer: "4",
        explanation: "2x + 4 = 12, so 2x = 8 and x = 4.",
      });

      expect(
        prismaMock.dailyChallengeAttempt.findUnique,
      ).toHaveBeenCalledWith({
        where: {
          challengeId_userId: {
            challengeId: "challenge-123",
            userId: learner.id,
          },
        },
        select: {
          isCorrect: true,
          score: true,
          submittedAt: true,
        },
      });
    });

    it("returns a server error when challenge retrieval fails", async () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      prismaMock.dailyChallenge.findFirst.mockRejectedValue(
        new Error("Database unavailable"),
      );

      const response = await GET();

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: "Unable to load your daily challenge.",
      });

      consoleError.mockRestore();
    });
  });

  describe("POST /api/daily-challenge", () => {
    it("requires authentication", async () => {
      authUserMock.getAuthenticatedUser.mockResolvedValue(null);

      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "4",
        }),
      );

      expect(response.status).toBe(401);
      expect(prismaMock.dailyChallengeAttempt.create).not.toHaveBeenCalled();
    });

    it("requires a learner grade", async () => {
      prismaMock.studentProfile.findUnique.mockResolvedValue({
        gradeLevel: null,
      });

      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "4",
        }),
      );

      expect(response.status).toBe(409);
      expect(prismaMock.dailyChallenge.findFirst).not.toHaveBeenCalled();
    });

    it("rejects malformed or empty submissions", async () => {
      const response = await POST(
        makeRequest({
          challengeId: "",
          answer: "",
        }),
      );

      expect(response.status).toBe(400);
      expect(prismaMock.dailyChallenge.findFirst).not.toHaveBeenCalled();
    });

    it("rejects answers longer than 300 characters", async () => {
      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "x".repeat(301),
        }),
      );

      expect(response.status).toBe(400);
      expect(prismaMock.dailyChallenge.findFirst).not.toHaveBeenCalled();
    });

    it("rejects a challenge that is unavailable for the learner", async () => {
      prismaMock.dailyChallenge.findFirst.mockResolvedValue(null);

      const response = await POST(
        makeRequest({
          challengeId: "another-grade-challenge",
          answer: "4",
        }),
      );

      expect(response.status).toBe(404);
      expect(prismaMock.dailyChallengeAttempt.create).not.toHaveBeenCalled();

      const query = prismaMock.dailyChallenge.findFirst.mock.calls[0][0];

      expect(query.where.gradeLevel).toBe(gradeLevel);
      expect(query.where.status).toBe("PUBLISHED");
      expect(query.where.challengeDate).toEqual(getTodayUtc());
    });

    it("rejects an answer that is not one of the published options", async () => {
      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "100",
        }),
      );

      expect(response.status).toBe(400);
      expect(prismaMock.dailyChallengeAttempt.create).not.toHaveBeenCalled();
    });

    it("awards full points for a correct answer", async () => {
      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: " 4 ",
        }),
      );

      expect(response.status).toBe(200);

      expect(await response.json()).toEqual({
        success: true,
        result: {
          isCorrect: true,
          score: 100,
          correctAnswer: "4",
          explanation: "2x + 4 = 12, so 2x = 8 and x = 4.",
          message: "Excellent work! You earned 100 points.",
        },
      });

      expect(prismaMock.dailyChallengeAttempt.create).toHaveBeenCalledWith({
        data: {
          challengeId: "challenge-123",
          userId: learner.id,
          answer: "4",
          isCorrect: true,
          score: 100,
        },
      });
    });

    it("records an incorrect answer with zero points", async () => {
      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "3",
        }),
      );

      expect(response.status).toBe(200);

      expect(await response.json()).toEqual({
        success: true,
        result: {
          isCorrect: false,
          score: 0,
          correctAnswer: "4",
          explanation: "2x + 4 = 12, so 2x = 8 and x = 4.",
          message: "Good effort! Review the explanation and keep learning.",
        },
      });

      expect(prismaMock.dailyChallengeAttempt.create).toHaveBeenCalledWith({
        data: {
          challengeId: "challenge-123",
          userId: learner.id,
          answer: "3",
          isCorrect: false,
          score: 0,
        },
      });
    });

    it("does not award points when an answer differs only in letter case", async () => {
      prismaMock.dailyChallenge.findFirst.mockResolvedValue(
        makeChallenge({
          options: ["Accra", "Kumasi", "Tamale"],
          correctAnswer: "Accra",
        }),
      );

      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "kumasi",
        }),
      );

      expect(response.status).toBe(200);

      const body = await response.json();

      expect(body.result.isCorrect).toBe(false);
      expect(body.result.score).toBe(0);
    });

    it("returns the existing attempt when a duplicate submission is made", async () => {
      const submittedAt = new Date("2026-12-09T10:00:00.000Z");

      prismaMock.dailyChallengeAttempt.create.mockRejectedValue({
        code: "P2002",
      });

      prismaMock.dailyChallengeAttempt.findUnique.mockResolvedValue({
        isCorrect: true,
        score: 100,
        submittedAt,
      });

      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "4",
        }),
      );

      expect(response.status).toBe(409);

      expect(await response.json()).toEqual({
        error: "You have already submitted an answer for this challenge.",
        attempt: {
          isCorrect: true,
          score: 100,
          submittedAt: submittedAt.toISOString(),
          correctAnswer: "4",
          explanation: "2x + 4 = 12, so 2x = 8 and x = 4.",
        },
      });

      expect(prismaMock.dailyChallengeAttempt.create).toHaveBeenCalledTimes(1);
    });

    it("returns a server error when saving an attempt fails unexpectedly", async () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      prismaMock.dailyChallengeAttempt.create.mockRejectedValue(
        new Error("Database unavailable"),
      );

      const response = await POST(
        makeRequest({
          challengeId: "challenge-123",
          answer: "4",
        }),
      );

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: "Unable to submit your answer. Please try again.",
      });

      consoleError.mockRestore();
    });
  });
});
