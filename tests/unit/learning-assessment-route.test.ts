
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLinearEquationsAssessment,
  getLinearEquationsQuestionSet,
} from "@/lib/learning/grade-8/mathematics/linear-equations-assessment-registry";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  studentProfileFindUnique: vi.fn(),
  learningActivityCreate: vi.fn(),
}));

vi.mock("@/lib/auth/get-authenticated-user", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    studentProfile: {
      findUnique: mocks.studentProfileFindUnique,
    },
    learningActivity: {
      create: mocks.learningActivityCreate,
    },
  },
}));

import { POST } from "@/app/api/learning/assessment/route";
import { grade8LinearEquationsLesson } from "@/lib/learning/grade-8/mathematics/linear-equations";

const questions = grade8LinearEquationsLesson.assessmentQuestions;

function makeAnswers(
  answerForQuestion: (correctAnswer: number, index: number) => number =
    (correctAnswer) => correctAnswer,
) {
  return Object.fromEntries(
    questions.map((question, index) => [
      question.id,
      answerForQuestion(question.correctAnswer, index),
    ]),
  );
}

function makeAnswersFor(
  questions: Array<{
    id: string;
    correctAnswer: number;
  }>,
  answerForQuestion: (correctAnswer: number, index: number) => number =
    (correctAnswer) => correctAnswer,
) {
  return Object.fromEntries(
    questions.map((question, index) => [
      question.id,
      answerForQuestion(question.correctAnswer, index),
    ]),
  );
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/learning/assessment", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function readResponse(response: Response) {
  return response.json();
}

describe("Learning assessment API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.getAuthenticatedUser.mockResolvedValue({
      id: "learner-1",
      name: "Test Learner",
    });

    mocks.studentProfileFindUnique.mockResolvedValue({
      gradeLevel: "Grade 8",
    });

   mocks.learningActivityCreate.mockImplementation(
  async ({ data }) => ({
        id: "activity-1",
        score: data.score,
        maxScore: data.maxScore,
        completedAt: data.completedAt,
      }),
    );
  });

  it("returns 401 when the learner is not authenticated", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue(null);

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers: makeAnswers(),
      }),
    );

    expect(response.status).toBe(401);
    expect(mocks.studentProfileFindUnique).not.toHaveBeenCalled();
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("returns 403 when the learner has no student profile", async () => {
    mocks.studentProfileFindUnique.mockResolvedValue(null);

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers: makeAnswers(),
      }),
    );

    expect(response.status).toBe(403);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("returns 409 when the learner has no grade level", async () => {
    mocks.studentProfileFindUnique.mockResolvedValue({
      gradeLevel: null,
    });

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers: makeAnswers(),
      }),
    );

    expect(response.status).toBe(409);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", async () => {
    const request = new Request(
      "http://localhost/api/learning/assessment",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: "{invalid-json",
      },
    );

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects a non-object request body", async () => {
    const response = await POST(makeRequest(null));

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects an unsupported assessment key", async () => {
    const response = await POST(
      makeRequest({
        assessmentKey: "unsupported-assessment",
        answers: makeAnswers(),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects a submission without answers", async () => {
    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects incomplete answers", async () => {
    const answers = makeAnswers();
    delete answers["assessment-10"];

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects extra question IDs", async () => {
    const answers = {
      ...makeAnswers(),
      "unknown-question": 0,
    };

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects negative answer indexes", async () => {
    const answers = makeAnswers();
    answers["assessment-1"] = -1;

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects non-integer answer indexes", async () => {
    const answers = makeAnswers();
    answers["assessment-1"] = 1.5;

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects answer indexes outside the question options", async () => {
    const answers = makeAnswers();
    answers["assessment-1"] = 4;

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("calculates a perfect score using the official questions", async () => {
    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers: makeAnswers(),
      }),
    );

    const body = await readResponse(response);

    const expectedTotal = questions.reduce(
      (total, question) => total + question.points,
      0,
    );

    expect(response.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.activity.score).toBe(expectedTotal);
    expect(body.activity.maxScore).toBe(expectedTotal);

    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "learner-1",
          activityType: "ASSESSMENT",
          status: "COMPLETED",
          score: expectedTotal,
          maxScore: expectedTotal,
        }),
      }),
    );
    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
  expect.objectContaining({
    data: expect.objectContaining({
      answers: makeAnswers(),
    }),
  }),


);
  });


  it("saves a Version 2 baseline assessment with 12 server-approved questions", async () => {
    const questionSet = getLinearEquationsQuestionSet({
      version: 2,
      mode: "baseline",
    });

    if (!questionSet.success) {
      throw new Error(questionSet.error);
    }

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        version: 2,
        mode: "baseline",
        answers: makeAnswersFor(questionSet.questions),
      }),
    );

    const body = await readResponse(response);

    expect(response.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.assessment).toEqual({
      assessmentKey: "grade-8-linear-equations",
      version: 2,
      mode: "baseline",
      questionCount: 12,
    });
    expect(body.activity.score).toBe(12);
    expect(body.activity.maxScore).toBe(12);

    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "learner-1",
          score: 12,
          maxScore: 12,
          metadata: expect.objectContaining({
            assessmentVersion: 2,
            assessmentMode: "baseline",
            skillDefinitionVersion: "linear-equations-skills-v1",
            questionCount: 12,
          }),
        }),
      }),
    );
  });

 it("saves a valid Version 2 targeted-practice assessment", async () => {
  const assessment = getLinearEquationsAssessment(2);

  const questions = assessment.questions
    .filter((question) => question.skillKey === "one-step-equations")
    .slice(0, 5);

  const questionIds = questions.map((question) => question.id);

  const response = await POST(
    makeRequest({
      assessmentKey: "grade-8-linear-equations",
      version: 2,
      mode: "targeted-practice",
      questionIds,
      answers: makeAnswersFor(questions),
    }),
  );

  const body = await readResponse(response);

  expect(response.status).toBe(201);
  expect(body.success).toBe(true);
  expect(body.assessment.version).toBe(2);
  expect(body.assessment.mode).toBe("targeted-practice");
  expect(body.assessment.questionCount).toBe(5);
  expect(body.activity.score).toBe(5);
  expect(body.activity.maxScore).toBe(5);

  expect(
    new Set(questions.map((question) => question.skillKey)).size,
  ).toBe(1);

  expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        metadata: expect.objectContaining({
          assessmentVersion: 2,
          assessmentMode: "targeted-practice",
          questionCount: 5,
          questionIds,
        }),
      }),
    }),
  );
});

it("rejects targeted practice containing multiple skills", async () => {
  const assessment = getLinearEquationsAssessment(2);

  const questions = [
    ...assessment.questions
      .filter((question) => question.skillKey === "one-step-equations")
      .slice(0, 3),
    ...assessment.questions
      .filter((question) => question.skillKey === "two-step-equations")
      .slice(0, 2),
  ];

  const response = await POST(
    makeRequest({
      assessmentKey: "grade-8-linear-equations",
      version: 2,
      mode: "targeted-practice",
      questionIds: questions.map((question) => question.id),
      answers: makeAnswersFor(questions),
    }),
  );

  const body = await readResponse(response);

  expect(response.status).toBe(400);
  expect(body.error).toContain("one skill");
  expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
});

  it("rejects Version 2 submissions without a valid mode", async () => {
    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        version: 2,
        answers: {},
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects targeted practice containing unapproved question IDs", async () => {
    const assessment = getLinearEquationsAssessment(2);
    const questions = assessment.questions.slice(0, 4);
    const questionIds = [
      ...questions.map((question) => question.id),
      "unapproved-question",
    ];

    const answers = makeAnswersFor(questions);

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        version: 2,
        mode: "targeted-practice",
        questionIds,
        answers: {
          ...answers,
          "unapproved-question": 0,
        },
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects incomplete Version 2 baseline answers", async () => {
    const questionSet = getLinearEquationsQuestionSet({
      version: 2,
      mode: "baseline",
    });

    if (!questionSet.success) {
      throw new Error(questionSet.error);
    }

    const answers = makeAnswersFor(questionSet.questions);
    delete answers[questionSet.questions[0].id];

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        version: 2,
        mode: "baseline",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("rejects invalid answer indexes in Version 2", async () => {
    const questionSet = getLinearEquationsQuestionSet({
      version: 2,
      mode: "baseline",
    });

    if (!questionSet.success) {
      throw new Error(questionSet.error);
    }

    const answers = makeAnswersFor(questionSet.questions);
    answers[questionSet.questions[0].id] = 999;

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        version: 2,
        mode: "baseline",
        answers,
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.learningActivityCreate).not.toHaveBeenCalled();
  });

  it("does not trust client-supplied scores for Version 2", async () => {
    const questionSet = getLinearEquationsQuestionSet({
      version: 2,
      mode: "baseline",
    });

    if (!questionSet.success) {
      throw new Error(questionSet.error);
    }

    const answers = makeAnswersFor(
      questionSet.questions,
      (correctAnswer, index) => index === 0
        ? (correctAnswer + 1) % questionSet.questions[index].options.length
        : correctAnswer,
    );

    const expectedScore = questionSet.questions.reduce(
      (total, question) =>
        total +
        (answers[question.id] === question.correctAnswer
          ? question.points
          : 0),
      0,
    );

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        version: 2,
        mode: "baseline",
        answers,
        score: 999,
        total: 999,
        percentage: 100,
        userId: "another-user",
      }),
    );

    const body = await readResponse(response);

    expect(response.status).toBe(201);
    expect(body.activity.score).toBe(expectedScore);
    expect(body.activity.score).toBeLessThan(12);

    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "learner-1",
          score: expectedScore,
          maxScore: 12,
        }),
      }),
    );
  });


  it("calculates an incorrect submission accurately", async () => {
    const answers = makeAnswers((correctAnswer) =>
      correctAnswer === 0 ? 1 : 0,
    );

    const expectedScore = questions.reduce(
      (total, question) =>
        total +
        (answers[question.id] === question.correctAnswer
          ? question.points
          : 0),
      0,
    );

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    const body = await readResponse(response);

    expect(response.status).toBe(201);
    expect(body.activity.score).toBe(expectedScore);
    expect(body.activity.maxScore).toBe(10);
  });

  it("does not trust a client-supplied score or total", async () => {
    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers: makeAnswers((correctAnswer, index) =>
          index === 0 ? 0 : correctAnswer,
        ),
        score: 999,
        total: 999,
        percentage: 100,
        userId: "another-user",
      }),
    );

    const body = await readResponse(response);

    const expectedScore = questions.reduce(
      (total, question, index) =>
        total +
        ((index === 0 ? 0 : question.correctAnswer) ===
        question.correctAnswer
          ? question.points
          : 0),
      0,
    );

    expect(response.status).toBe(201);
    expect(body.activity.score).toBe(expectedScore);

    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "learner-1",
          score: expectedScore,
        }),
      }),
    );

    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
  expect.objectContaining({
    data: expect.objectContaining({
      answers: makeAnswers((correctAnswer, index) =>
        index === 0 ? 0 : correctAnswer,
      ),
    }),
  }),
);
  });

  it("records an assessment as completed even when the learner scores zero", async () => {
    const answers = makeAnswers((correctAnswer) =>
      correctAnswer === 0 ? 1 : 0,
    );

    // Ensure every answer is wrong, including questions whose correct answer is 0.
    for (const question of questions) {
      answers[question.id] =
        question.correctAnswer === 0 ? 1 : 0;
    }

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers,
      }),
    );

    expect(response.status).toBe(201);

    expect(mocks.learningActivityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "COMPLETED",
          score: 0,
          maxScore: 10,
        }),
      }),
    );
  });

  it("returns 500 when saving the learning activity fails", async () => {
    mocks.learningActivityCreate.mockRejectedValue(
      new Error("Database unavailable"),
    );

    const response = await POST(
      makeRequest({
        assessmentKey: "grade-8-linear-equations",
        answers: makeAnswers(),
      }),
    );

    expect(response.status).toBe(500);

    const body = await readResponse(response);

    expect(body.error).toContain("Unable to save");
  });
});
