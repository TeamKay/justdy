
import { grade8LinearEquationsLesson } from "@/lib/learning/grade-8/mathematics/linear-equations";
import {
  grade8LinearEquationsAssessmentV2,
  type LinearEquationSkillKey,
  type VersionedAssessmentQuestion,
} from "@/lib/learning/grade-8/mathematics/linear-equations-assessment-bank";

export type LearningSkillStatus =
  | "potential-strength"
  | "practice-priority"
  | "developing"
  | "insufficient";

export type LearningSkillInsight = {
  assessmentVersion: 1 | 2;
  skillKey: string;
  label: string;
  correctResponses: number;
  totalResponses: number;
  distinctQuestions: number;
  availableQuestions: number;
  attempts: number;
  percentage: number | null;
  status: LearningSkillStatus;
};

export type LearningSkillRecord = {
  id: string;
  activityType: string;
  status: string;
  answers: unknown;
  metadata: unknown;
};

type SkillDefinition = {
  key: LinearEquationSkillKey;
  label: string;
  questionIds: string[];
};

type QuestionDefinition = {
  id: string;
  correctAnswer: number;
  optionCount: number;
  skillKey: LinearEquationSkillKey;
};

const ASSESSMENT_KEY = "grade-8-linear-equations";

const SKILL_LABELS: Record<LinearEquationSkillKey, string> = {
  "one-step-equations": "Solving one-step equations",
  "two-step-equations": "Solving two-step equations",
  "negative-number-equations":
    "Solving equations with negative numbers",
  "fraction-equations": "Solving equations involving fractions",
  "word-problem-translation":
    "Translating word problems into equations",
  "checking-solutions": "Checking solutions by substitution",
};

const LEGACY_SKILLS: Record<string, LinearEquationSkillKey> = {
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
};

const SKILL_ORDER: LinearEquationSkillKey[] = [
  "one-step-equations",
  "two-step-equations",
  "negative-number-equations",
  "fraction-equations",
  "word-problem-translation",
  "checking-solutions",
];

const version1Questions: QuestionDefinition[] =
  grade8LinearEquationsLesson.assessmentQuestions.map((question) => ({
    id: question.id,
    correctAnswer: question.correctAnswer,
    optionCount: question.options.length,
    skillKey: LEGACY_SKILLS[question.id],
  }));

const version2Questions: QuestionDefinition[] =
  grade8LinearEquationsAssessmentV2.questions.map(
    (question: VersionedAssessmentQuestion) => ({
      id: question.id,
      correctAnswer: question.correctAnswer,
      optionCount: question.options.length,
      skillKey: question.skillKey,
    }),
  );

function buildSkillDefinitions(
  questions: QuestionDefinition[],
): SkillDefinition[] {
  return SKILL_ORDER.map((key) => ({
    key,
    label: SKILL_LABELS[key],
    questionIds: questions
      .filter((question) => question.skillKey === key)
      .map((question) => question.id),
  }));
}

const VERSION_DEFINITIONS = {
  1: {
    questions: version1Questions,
    skills: buildSkillDefinitions(version1Questions),
  },
  2: {
    questions: version2Questions,
    skills: buildSkillDefinitions(version2Questions),
  },
} as const;

const MIN_RESPONSES = 3;
const MIN_ATTEMPTS = 2;
const MIN_DISTINCT_QUESTIONS = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getAssessmentVersion(metadata: unknown): 1 | 2 | null {
  if (!isRecord(metadata)) return null;

  if (
    metadata.assessmentKey !== ASSESSMENT_KEY ||
    typeof metadata.gradeLevel !== "string" ||
    metadata.gradeLevel.trim().length === 0
  ) {
    return null;
  }

  if (metadata.assessmentVersion === 1) return 1;
  if (metadata.assessmentVersion === 2) return 2;

  return null;
}

function hasMatchingVersion2QuestionIds(
  metadata: unknown,
  answers: Record<string, unknown>,
): boolean {
  if (!isRecord(metadata) || !Array.isArray(metadata.questionIds)) {
    return false;
  }

  const questionIds = metadata.questionIds;

  if (
    questionIds.some(
      (id) => typeof id !== "string" || id.trim().length === 0,
    ) ||
    new Set(questionIds).size !== questionIds.length
  ) {
    return false;
  }

  const answerIds = Object.keys(answers);

  return (
    questionIds.length === answerIds.length &&
    questionIds.every((id) => answerIds.includes(id as string))
  );
}

function classifySkill(
  correctResponses: number,
  totalResponses: number,
  distinctQuestions: number,
  attempts: number,
): LearningSkillStatus {
  if (
    totalResponses < MIN_RESPONSES ||
    attempts < MIN_ATTEMPTS ||
    distinctQuestions < MIN_DISTINCT_QUESTIONS
  ) {
    return "insufficient";
  }

  const percentage = (correctResponses / totalResponses) * 100;

  if (percentage >= 80) return "potential-strength";
  if (percentage < 60) return "practice-priority";

  return "developing";
}

function calculateInsightsForVersion(
  records: LearningSkillRecord[],
  version: 1 | 2,
): LearningSkillInsight[] {
  const definition = VERSION_DEFINITIONS[version];
  const questionById = new Map(
    definition.questions.map((question) => [question.id, question]),
  );

  const validAttempts = new Map<
    string,
    Record<string, number>
  >();

  for (const record of records) {
    if (
      record.activityType.trim().toUpperCase() !== "ASSESSMENT" ||
      record.status.trim().toUpperCase() !== "COMPLETED" ||
      validAttempts.has(record.id) ||
      !isRecord(record.answers) ||
      getAssessmentVersion(record.metadata) !== version
    ) {
      continue;
    }

    if (
      version === 2 &&
      !hasMatchingVersion2QuestionIds(record.metadata, record.answers)
    ) {
      continue;
    }

    const answers: Record<string, number> = {};

    for (const [questionId, selectedOption] of Object.entries(
      record.answers,
    )) {
      const question = questionById.get(questionId);

      if (
        question &&
        typeof selectedOption === "number" &&
        Number.isInteger(selectedOption) &&
        selectedOption >= 0 &&
        selectedOption < question.optionCount
      ) {
        answers[questionId] = selectedOption;
      }
    }

    if (Object.keys(answers).length > 0) {
      validAttempts.set(record.id, answers);
    }
  }

  return definition.skills.map((skill) => {
    let correctResponses = 0;
    let totalResponses = 0;

    const distinctQuestions = new Set<string>();
    const attempts = new Set<string>();

    for (const [attemptId, answers] of validAttempts) {
      for (const questionId of skill.questionIds) {
        if (!Object.hasOwn(answers, questionId)) continue;

        const question = questionById.get(questionId);
        if (!question) continue;

        totalResponses += 1;
        distinctQuestions.add(questionId);
        attempts.add(attemptId);

        if (answers[questionId] === question.correctAnswer) {
          correctResponses += 1;
        }
      }
    }

    const percentage =
      totalResponses > 0
        ? Math.round((correctResponses / totalResponses) * 100)
        : null;

    return {
      assessmentVersion: version,
      skillKey: skill.key,
      label: skill.label,
      correctResponses,
      totalResponses,
      distinctQuestions: distinctQuestions.size,
      availableQuestions: skill.questionIds.length,
      attempts: attempts.size,
      percentage,
      status: classifySkill(
        correctResponses,
        totalResponses,
        distinctQuestions.size,
        attempts.size,
      ),
    };
  });
}

export function calculateLearningSkillInsights(
  records: LearningSkillRecord[],
): LearningSkillInsight[] {
  // Prefer the newer question bank when it has valid saved evidence.
  // Never combine responses from different assessment versions.
  const version2Insights = calculateInsightsForVersion(records, 2);

  if (version2Insights.some((skill) => skill.totalResponses > 0)) {
    return version2Insights;
  }

  return calculateInsightsForVersion(records, 1);
}
