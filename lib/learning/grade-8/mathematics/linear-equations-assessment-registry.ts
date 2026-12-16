
import { grade8LinearEquationsLesson } from "./linear-equations";
import {
  grade8LinearEquationsAssessmentV2,
  type VersionedAssessmentQuestion,
} from "./linear-equations-assessment-bank";

export type LinearEquationsAssessmentMode =
  | "baseline"
  | "targeted-practice";

export type RegisteredAssessmentQuestion =
  VersionedAssessmentQuestion;

export type LinearEquationsAssessmentDefinition = {
  assessmentKey: "grade-8-linear-equations";
  version: 1 | 2;
  skillDefinitionVersion: string;
  questions: RegisteredAssessmentQuestion[];
};

export const LINEAR_EQUATIONS_BASELINE_QUESTION_IDS = [
  "assessment-1",
  "assessment-2",
  "assessment-4",
  "assessment-5",
  "assessment-6",
  "v2-negative-01",
  "assessment-7",
  "v2-fraction-01",
  "assessment-8",
  "assessment-9",
  "assessment-10",
  "v2-check-01",
] as const;

const legacySkillKeys = {
  "assessment-1": "one-step-equations",
  "assessment-2": "one-step-equations",
  "assessment-3": "one-step-equations",
  "assessment-4": "two-step-equations",
  "assessment-5": "two-step-equations",
  "assessment-6": "negative-number-equations",
  "assessment-7": "fraction-equations",
  "assessment-8": "word-problem-translation",
  "assessment-9": "word-problem-translation",
  "assessment-10": "checking-solutions",
} as const;

const version1Questions: RegisteredAssessmentQuestion[] =
  grade8LinearEquationsLesson.assessmentQuestions.map((question) => ({
    ...question,
    skillKey: legacySkillKeys[
      question.id as keyof typeof legacySkillKeys
    ],
  }));

const version2Questions =
  grade8LinearEquationsAssessmentV2.questions;

export function getLinearEquationsAssessment(
  version: 1 | 2,
): LinearEquationsAssessmentDefinition {
  if (version === 1) {
    return {
      assessmentKey: "grade-8-linear-equations",
      version: 1,
      skillDefinitionVersion: "linear-equations-skills-v1",
      questions: version1Questions,
    };
  }

  return {
    assessmentKey: "grade-8-linear-equations",
    version: 2,
    skillDefinitionVersion: "linear-equations-skills-v1",
    questions: version2Questions,
  };
}

export type QuestionSetResult =
  | {
      success: true;
      assessment: LinearEquationsAssessmentDefinition;
      mode: LinearEquationsAssessmentMode | "legacy";
      questions: RegisteredAssessmentQuestion[];
    }
  | {
      success: false;
      error: string;
    };

export function getLinearEquationsQuestionSet(input: {
  version?: unknown;
  mode?: unknown;
  questionIds?: unknown;
}): QuestionSetResult {
  // Missing version means Version 1 for backward compatibility.
  const version = input.version === undefined ? 1 : input.version;

  if (version !== 1 && version !== 2) {
    return {
      success: false,
      error: "Unsupported assessment version.",
    };
  }

  const assessment = getLinearEquationsAssessment(version);

  if (version === 1) {
    return {
      success: true,
      assessment,
      mode: "legacy",
      questions: assessment.questions,
    };
  }

  if (
    input.mode !== "baseline" &&
    input.mode !== "targeted-practice"
  ) {
    return {
      success: false,
      error: "A valid Version 2 assessment mode is required.",
    };
  }

  if (input.mode === "baseline") {
    const baselineQuestions = LINEAR_EQUATIONS_BASELINE_QUESTION_IDS.map(
      (id) => assessment.questions.find((question) => question.id === id),
    );

    if (baselineQuestions.some((question) => !question)) {
      return {
        success: false,
        error: "The baseline assessment configuration is incomplete.",
      };
    }

    return {
      success: true,
      assessment,
      mode: "baseline",
      questions: baselineQuestions as RegisteredAssessmentQuestion[],
    };
  }

  if (!Array.isArray(input.questionIds)) {
    return {
      success: false,
      error: "Targeted practice requires a list of question IDs.",
    };
  }

  const questionIds = input.questionIds;

  if (
    questionIds.length < 5 ||
    questionIds.length > 10 ||
    questionIds.some(
      (id) => typeof id !== "string" || id.trim().length === 0,
    ) ||
    new Set(questionIds).size !== questionIds.length
  ) {
    return {
      success: false,
      error: "Targeted practice must contain 5–10 unique question IDs.",
    };
  }

  const selectedQuestions = questionIds.map((id) =>
    assessment.questions.find((question) => question.id === id),
  );

  if (selectedQuestions.some((question) => !question)) {
    return {
      success: false,
      error: "One or more targeted practice questions are not approved.",
    };
  }

  return {
    success: true,
    assessment,
    mode: "targeted-practice",
    questions: selectedQuestions as RegisteredAssessmentQuestion[],
  };
}
