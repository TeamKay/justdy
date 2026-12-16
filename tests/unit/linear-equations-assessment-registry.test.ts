
import { describe, expect, it } from "vitest";
import {
  getLinearEquationsAssessment,
  getLinearEquationsQuestionSet,
  LINEAR_EQUATIONS_BASELINE_QUESTION_IDS,
} from "../../lib/learning/grade-8/mathematics/linear-equations-assessment-registry";

describe("Linear Equations Assessment Registry", () => {
  it("preserves the original ten-question Version 1 assessment", () => {
    const result = getLinearEquationsQuestionSet({});

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.assessment.version).toBe(1);
      expect(result.mode).toBe("legacy");
      expect(result.questions).toHaveLength(10);
    }
  });

  it("supports an explicitly requested Version 1 assessment", () => {
    const result = getLinearEquationsQuestionSet({ version: 1 });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.questions).toHaveLength(10);
    }
  });

  it("rejects unsupported assessment versions", () => {
    const result = getLinearEquationsQuestionSet({ version: 3 });

    expect(result.success).toBe(false);
  });

  it("requires a mode for Version 2", () => {
    const result = getLinearEquationsQuestionSet({ version: 2 });

    expect(result.success).toBe(false);
  });

  it("provides a balanced 12-question Version 2 baseline", () => {
    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "baseline",
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.questions).toHaveLength(12);

      const counts = new Map<string, number>();

      for (const question of result.questions) {
        counts.set(
          question.skillKey,
          (counts.get(question.skillKey) ?? 0) + 1,
        );
      }

      expect([...counts.values()]).toEqual([2, 2, 2, 2, 2, 2]);
    }
  });

  it("keeps the baseline question IDs fixed", () => {
    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "baseline",
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.questions.map((question) => question.id)).toEqual(
        [...LINEAR_EQUATIONS_BASELINE_QUESTION_IDS],
      );
    }
  });

  it("accepts valid targeted practice questions", () => {
    const assessment = getLinearEquationsAssessment(2);
    const questionIds = assessment.questions
      .slice(0, 5)
      .map((question) => question.id);

    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "targeted-practice",
      questionIds,
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.mode).toBe("targeted-practice");
      expect(result.questions).toHaveLength(5);
    }
  });

  it("rejects targeted practice with fewer than five questions", () => {
    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "targeted-practice",
      questionIds: ["assessment-1", "assessment-2"],
    });

    expect(result.success).toBe(false);
  });

  it("rejects duplicate targeted question IDs", () => {
    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "targeted-practice",
      questionIds: [
        "assessment-1",
        "assessment-1",
        "assessment-2",
        "assessment-4",
        "assessment-5",
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown targeted question IDs", () => {
    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "targeted-practice",
      questionIds: [
        "assessment-1",
        "assessment-2",
        "assessment-4",
        "assessment-5",
        "not-an-approved-question",
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects invalid Version 2 modes", () => {
    const result = getLinearEquationsQuestionSet({
      version: 2,
      mode: "random-mode",
    });

    expect(result.success).toBe(false);
  });
});
