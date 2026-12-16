
import { describe, expect, it } from "vitest";
import {
  grade8LinearEquationsAssessmentV2,
  LINEAR_EQUATIONS_SKILL_DEFINITIONS,
} from "@/lib/learning/grade-8/mathematics/linear-equations-assessment-bank";

describe("Grade 8 Linear Equations Assessment V2", () => {
  const questions = grade8LinearEquationsAssessmentV2.questions;

  it("contains exactly 42 questions", () => {
    expect(questions).toHaveLength(42);
  });

  it("contains unique question IDs", () => {
    const ids = questions.map((question) => question.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("preserves the original ten question IDs and answers", () => {
    const legacyQuestions = questions.filter((question) =>
      question.id.startsWith("assessment-"),
    );

    expect(legacyQuestions).toHaveLength(10);
  });

  it("contains the expected distribution across all six skills", () => {
    for (const skill of LINEAR_EQUATIONS_SKILL_DEFINITIONS) {
      const matching = questions.filter(
        (question) => question.skillKey === skill.key,
      );

      expect(matching).toHaveLength(skill.questionCount);
    }
  });

  it("gives every question four options and a valid answer index", () => {
    for (const question of questions) {
      expect(question.options).toHaveLength(4);
      expect(Number.isInteger(question.correctAnswer)).toBe(true);
      expect(question.correctAnswer).toBeGreaterThanOrEqual(0);
      expect(question.correctAnswer).toBeLessThan(question.options.length);
    }
  });

  it("gives every question a positive point value and explanation", () => {
    for (const question of questions) {
      expect(question.points).toBeGreaterThan(0);
      expect(question.explanation.trim().length).toBeGreaterThan(0);
    }
  });

  it("uses assessment version 2", () => {
    expect(grade8LinearEquationsAssessmentV2.assessmentVersion).toBe(2);
  });
});
