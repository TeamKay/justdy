
import { describe, expect, it } from "vitest";
import {
  grade8LinearEquationsAssessmentV2,
} from "@/lib/learning/grade-8/mathematics/linear-equations-assessment-bank";
import {
  calculateLearningSkillInsights,
  type LearningSkillRecord,
} from "@/lib/learning/skill-insights";

const correctAnswers: Record<string, number> = {
  "assessment-1": 2,
  "assessment-2": 1,
  "assessment-3": 2,
  "assessment-4": 2,
  "assessment-5": 2,
  "assessment-6": 0,
  "assessment-7": 1,
  "assessment-8": 1,
  "assessment-9": 2,
  "assessment-10": 2,
};

function makeRecord(
  id: string,
  overrides: Partial<LearningSkillRecord> = {},
): LearningSkillRecord {
  return {
    id,
    activityType: "ASSESSMENT",
    status: "COMPLETED",
    answers: { ...correctAnswers },
    metadata: {
      assessmentKey: "grade-8-linear-equations",
      assessmentVersion: 1,
      gradeLevel: "Grade 8",
    },
    ...overrides,
  };
}


function makeV2Record(
  id: string,
  overrides: Partial<LearningSkillRecord> = {},
): LearningSkillRecord {
  const answers = Object.fromEntries(
    grade8LinearEquationsAssessmentV2.questions.map((question) => [
      question.id,
      question.correctAnswer,
    ]),
  );

  return {
    id,
    activityType: "ASSESSMENT",
    status: "COMPLETED",
    answers,
    metadata: {
      assessmentKey: "grade-8-linear-equations",
      assessmentVersion: 2,
      assessmentMode: "baseline",
      skillDefinitionVersion: "linear-equations-skills-v1",
      gradeLevel: "Grade 8",
      questionIds: Object.keys(answers),
    },
    ...overrides,
  };
}


function getSkill(
  records: LearningSkillRecord[],
  key: string,
) {
  return calculateLearningSkillInsights(records).find(
    (skill) => skill.skillKey === key,
  )!;
}

describe("calculateLearningSkillInsights", () => {
  it("returns all six official skill categories", () => {
    const result = calculateLearningSkillInsights([]);

    expect(result).toHaveLength(6);
    expect(result.every((skill) => skill.status === "insufficient")).toBe(true);
  });

  it("identifies a potential strength from repeated correct evidence", () => {
    const result = getSkill(
      [
        makeRecord("attempt-1"),
        makeRecord("attempt-2"),
      ],
      "one-step-equations",
    );

    expect(result.status).toBe("potential-strength");
    expect(result.correctResponses).toBe(6);
    expect(result.totalResponses).toBe(6);
    expect(result.percentage).toBe(100);
    expect(result.attempts).toBe(2);
    expect(result.distinctQuestions).toBe(3);
  });

  it("identifies a practice priority from repeated low performance", () => {
    const wrongAnswers = {
      ...correctAnswers,
      "assessment-1": 0,
      "assessment-2": 0,
      "assessment-3": 0,
    };

    const result = getSkill(
      [
        makeRecord("attempt-1", { answers: wrongAnswers }),
        makeRecord("attempt-2", { answers: wrongAnswers }),
      ],
      "one-step-equations",
    );

    expect(result.status).toBe("practice-priority");
    expect(result.correctResponses).toBe(0);
    expect(result.percentage).toBe(0);
  });

 it("classifies middle-range performance as developing", () => {
  const answers = {
    ...correctAnswers,
    "assessment-1": 0,
    "assessment-2": 0,
  };

  const result = getSkill(
    [
      makeRecord("attempt-1", { answers }),
      makeRecord("attempt-2"),
    ],
    "one-step-equations",
  );

  expect(result.status).toBe("developing");
  expect(result.percentage).toBe(67);
});

  it("does not classify a skill using only one attempt", () => {
    const result = getSkill(
      [makeRecord("attempt-1")],
      "one-step-equations",
    );

    expect(result.status).toBe("insufficient");
  });

  it("does not classify a skill with fewer than three responses", () => {
    const result = getSkill(
      [
        makeRecord("attempt-1"),
        makeRecord("attempt-2"),
      ],
      "two-step-equations",
    );

    expect(result.totalResponses).toBe(4);
    expect(result.status).toBe("potential-strength");
  });

  it("does not infer broad strength from a single-question category", () => {
    const result = getSkill(
      [
        makeRecord("attempt-1"),
        makeRecord("attempt-2"),
        makeRecord("attempt-3"),
      ],
      "negative-number-equations",
    );

    expect(result.totalResponses).toBe(3);
    expect(result.distinctQuestions).toBe(1);
    expect(result.status).toBe("insufficient");
  });

  it("does not count repeated records with the same attempt ID twice", () => {
    const attempt = makeRecord("attempt-1");

    const result = getSkill(
      [attempt, attempt, makeRecord("attempt-2")],
      "one-step-equations",
    );

    expect(result.totalResponses).toBe(6);
    expect(result.attempts).toBe(2);
  });

  it("ignores unrelated game and resource activities", () => {
    const result = calculateLearningSkillInsights([
      makeRecord("game", { activityType: "GAME" }),
      makeRecord("resource", { activityType: "RESOURCE_USE" }),
    ]);

    expect(result.every((skill) => skill.totalResponses === 0)).toBe(true);
  });

  it("ignores incomplete assessment records", () => {
    const result = calculateLearningSkillInsights([
      makeRecord("attempt-1", { status: "STARTED" }),
    ]);

    expect(result.every((skill) => skill.totalResponses === 0)).toBe(true);
  });

  it("ignores historical attempts without saved answers", () => {
    const result = calculateLearningSkillInsights([
      makeRecord("old-attempt", { answers: null }),
    ]);

    expect(result.every((skill) => skill.totalResponses === 0)).toBe(true);
  });

 it("ignores unsupported assessment versions", () => {
  const result = calculateLearningSkillInsights([
    makeRecord("attempt-1", {
      metadata: {
        assessmentKey: "grade-8-linear-equations",
        assessmentVersion: 3,
        gradeLevel: "Grade 8",
      },
    }),
  ]);

  expect(result.every((skill) => skill.totalResponses === 0)).toBe(true);
});

  it("ignores invalid answer indexes", () => {
    const result = getSkill(
      [
        makeRecord("attempt-1", {
          answers: {
            ...correctAnswers,
            "assessment-1": 99,
          },
        }),
        makeRecord("attempt-2"),
      ],
      "one-step-equations",
    );

    expect(result.totalResponses).toBe(5);
    expect(result.status).toBe("potential-strength");
  });

  it("ignores malformed answer data", () => {
    const result = calculateLearningSkillInsights([
      makeRecord("attempt-1", { answers: ["invalid"] }),
    ]);

    expect(result.every((skill) => skill.totalResponses === 0)).toBe(true);
  });


  it("calculates Version 2 insights from the expanded question bank", () => {
    const result = calculateLearningSkillInsights([
      makeV2Record("v2-attempt-1"),
      makeV2Record("v2-attempt-2"),
    ]);

    expect(result).toHaveLength(6);
    expect(result.every((skill) => skill.assessmentVersion === 2)).toBe(true);

    const oneStep = result.find(
      (skill) => skill.skillKey === "one-step-equations",
    )!;

    expect(oneStep.availableQuestions).toBe(8);
    expect(oneStep.totalResponses).toBe(16);
    expect(oneStep.correctResponses).toBe(16);
    expect(oneStep.distinctQuestions).toBe(8);
    expect(oneStep.status).toBe("potential-strength");
  });

  it("does not combine Version 1 and Version 2 responses", () => {
    const result = calculateLearningSkillInsights([
      makeRecord("v1-attempt-1"),
      makeRecord("v1-attempt-2"),
      makeV2Record("v2-attempt-1"),
    ]);

    expect(result.every((skill) => skill.assessmentVersion === 2)).toBe(true);

    const oneStep = result.find(
      (skill) => skill.skillKey === "one-step-equations",
    )!;

    expect(oneStep.totalResponses).toBe(8);
    expect(oneStep.attempts).toBe(1);
    expect(oneStep.status).toBe("insufficient");
  });

  it("counts only questions actually answered in targeted practice", () => {
    const questions = grade8LinearEquationsAssessmentV2.questions.slice(0, 5);
    const answers = Object.fromEntries(
      questions.map((question) => [
        question.id,
        question.correctAnswer,
      ]),
    );

    const metadata = {
      assessmentKey: "grade-8-linear-equations",
      assessmentVersion: 2,
      assessmentMode: "targeted-practice",
      skillDefinitionVersion: "linear-equations-skills-v1",
      gradeLevel: "Grade 8",
      questionIds: questions.map((question) => question.id),
    };

    const result = calculateLearningSkillInsights([
      makeV2Record("targeted-1", { answers, metadata }),
      makeV2Record("targeted-2", { answers, metadata }),
    ]);

    const oneStep = result.find(
      (skill) => skill.skillKey === "one-step-equations",
    )!;

    expect(oneStep.totalResponses).toBe(
      questions.filter(
        (question) => question.skillKey === "one-step-equations",
      ).length * 2,
    );
  });

  it("ignores Version 2 records with mismatched question ID metadata", () => {
    const record = makeV2Record("invalid-v2", {
      metadata: {
        assessmentKey: "grade-8-linear-equations",
        assessmentVersion: 2,
        gradeLevel: "Grade 8",
        questionIds: ["assessment-1"],
      },
    });

    const result = calculateLearningSkillInsights([record]);

    expect(result.every((skill) => skill.totalResponses === 0)).toBe(true);
  });

  it("uses Version 1 insights when no valid Version 2 evidence exists", () => {
    const result = calculateLearningSkillInsights([
      makeRecord("v1-attempt-1"),
      makeRecord("v1-attempt-2"),
      makeV2Record("invalid-v2", {
        answers: null,
      }),
    ]);

    expect(result.every((skill) => skill.assessmentVersion === 1)).toBe(true);

    const oneStep = result.find(
      (skill) => skill.skillKey === "one-step-equations",
    )!;

    expect(oneStep.totalResponses).toBe(6);
    expect(oneStep.status).toBe("potential-strength");
  });

});
