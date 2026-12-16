
import { grade8LinearEquationsLesson } from "@/lib/learning/grade-8/mathematics/linear-equations";

export type LinearEquationSkillKey =
  | "one-step-equations"
  | "two-step-equations"
  | "negative-number-equations"
  | "fraction-equations"
  | "word-problem-translation"
  | "checking-solutions";

export type VersionedAssessmentQuestion = {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  points: number;
  skillKey: LinearEquationSkillKey;
};

export const LINEAR_EQUATIONS_ASSESSMENT_KEY =
  "grade-8-linear-equations";

export const LINEAR_EQUATIONS_ASSESSMENT_VERSION = 2;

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

// Version 1 questions are reused without changing their content or answer keys.
const LEGACY_QUESTIONS: VersionedAssessmentQuestion[] =
  grade8LinearEquationsLesson.assessmentQuestions.map((question) => ({
    ...question,
    skillKey: LEGACY_SKILLS[question.id],
  }));

const ADDITIONAL_QUESTIONS: VersionedAssessmentQuestion[] = [
  // ONE-STEP EQUATIONS: 5 additional questions
  {
    id: "v2-one-step-01",
    question: "Solve: x + 8 = 21",
    options: ["11", "12", "13", "14"],
    correctAnswer: 2,
    explanation: "Subtract 8 from both sides: x = 21 - 8 = 13.",
    points: 1,
    skillKey: "one-step-equations",
  },
  {
    id: "v2-one-step-02",
    question: "Solve: x - 6 = -2",
    options: ["2", "3", "4", "5"],
    correctAnswer: 2,
    explanation: "Add 6 to both sides: x = -2 + 6 = 4.",
    points: 1,
    skillKey: "one-step-equations",
  },
  {
    id: "v2-one-step-03",
    question: "Solve: 5x = 45",
    options: ["7", "8", "9", "10"],
    correctAnswer: 2,
    explanation: "Divide both sides by 5: x = 45 / 5 = 9.",
    points: 1,
    skillKey: "one-step-equations",
  },
  {
    id: "v2-one-step-04",
    question: "Solve: x / 4 = 3",
    options: ["7", "10", "12", "16"],
    correctAnswer: 2,
    explanation: "Multiply both sides by 4: x = 3 × 4 = 12.",
    points: 1,
    skillKey: "one-step-equations",
  },
  {
    id: "v2-one-step-05",
    question: "Solve: x - 5 = 7",
    options: ["10", "11", "12", "13"],
    correctAnswer: 2,
    explanation: "Add 5 to both sides: x = 7 + 5 = 12.",
    points: 1,
    skillKey: "one-step-equations",
  },

  // TWO-STEP EQUATIONS: 6 additional questions
  {
    id: "v2-two-step-01",
    question: "Solve: 2x + 3 = 15",
    options: ["5", "6", "7", "9"],
    correctAnswer: 1,
    explanation: "Subtract 3: 2x = 12. Divide by 2: x = 6.",
    points: 1,
    skillKey: "two-step-equations",
  },
  {
    id: "v2-two-step-02",
    question: "Solve: 5x - 4 = 21",
    options: ["4", "5", "6", "7"],
    correctAnswer: 1,
    explanation: "Add 4: 5x = 25. Divide by 5: x = 5.",
    points: 1,
    skillKey: "two-step-equations",
  },
  {
    id: "v2-two-step-03",
    question: "Solve: 3x + 8 = 29",
    options: ["5", "6", "7", "8"],
    correctAnswer: 2,
    explanation: "Subtract 8: 3x = 21. Divide by 3: x = 7.",
    points: 1,
    skillKey: "two-step-equations",
  },
  {
    id: "v2-two-step-04",
    question: "Solve: 7x - 6 = 22",
    options: ["3", "4", "5", "6"],
    correctAnswer: 1,
    explanation: "Add 6: 7x = 28. Divide by 7: x = 4.",
    points: 1,
    skillKey: "two-step-equations",
  },
  {
    id: "v2-two-step-05",
    question: "Solve: 4x + 9 = 1",
    options: ["-3", "-2", "2", "3"],
    correctAnswer: 1,
    explanation: "Subtract 9: 4x = -8. Divide by 4: x = -2.",
    points: 1,
    skillKey: "two-step-equations",
  },
  {
    id: "v2-two-step-06",
    question: "Solve: 6x - 5 = 31",
    options: ["5", "6", "7", "8"],
    correctAnswer: 1,
    explanation: "Add 5: 6x = 36. Divide by 6: x = 6.",
    points: 1,
    skillKey: "two-step-equations",
  },

  // NEGATIVE-NUMBER EQUATIONS: 5 additional questions
  {
    id: "v2-negative-01",
    question: "Solve: -3x = 18",
    options: ["-6", "-5", "5", "6"],
    correctAnswer: 0,
    explanation: "Divide both sides by -3: x = -6.",
    points: 1,
    skillKey: "negative-number-equations",
  },
  {
    id: "v2-negative-02",
    question: "Solve: -4x + 8 = 20",
    options: ["-4", "-3", "3", "4"],
    correctAnswer: 1,
    explanation: "Subtract 8: -4x = 12. Divide by -4: x = -3.",
    points: 1,
    skillKey: "negative-number-equations",
  },
  {
    id: "v2-negative-03",
    question: "Solve: -2x - 5 = 9",
    options: ["-7", "-2", "2", "7"],
    correctAnswer: 0,
    explanation: "Add 5: -2x = 14. Divide by -2: x = -7.",
    points: 1,
    skillKey: "negative-number-equations",
  },
  {
    id: "v2-negative-04",
    question: "Solve: 5 - x = 12",
    options: ["-7", "-5", "5", "7"],
    correctAnswer: 0,
    explanation: "Subtract 5: -x = 7. Multiply by -1: x = -7.",
    points: 1,
    skillKey: "negative-number-equations",
  },
  {
    id: "v2-negative-05",
    question: "Solve: -6x - 3 = 15",
    options: ["-3", "-2", "2", "3"],
    correctAnswer: 0,
    explanation: "Add 3: -6x = 18. Divide by -6: x = -3.",
    points: 1,
    skillKey: "negative-number-equations",
  },

  // FRACTION EQUATIONS: 5 additional questions
  {
    id: "v2-fraction-01",
    question: "Solve: x / 2 = 7",
    options: ["9", "12", "14", "16"],
    correctAnswer: 2,
    explanation: "Multiply both sides by 2: x = 14.",
    points: 1,
    skillKey: "fraction-equations",
  },
  {
    id: "v2-fraction-02",
    question: "Solve: x / 5 + 2 = 6",
    options: ["10", "15", "20", "25"],
    correctAnswer: 2,
    explanation: "Subtract 2: x / 5 = 4. Multiply by 5: x = 20.",
    points: 1,
    skillKey: "fraction-equations",
  },
  {
    id: "v2-fraction-03",
    question: "Solve: (x - 3) / 4 = 2",
    options: ["8", "10", "11", "12"],
    correctAnswer: 2,
    explanation: "Multiply by 4: x - 3 = 8. Add 3: x = 11.",
    points: 1,
    skillKey: "fraction-equations",
  },
  {
    id: "v2-fraction-04",
    question: "Solve: 3x / 4 = 9",
    options: ["9", "10", "12", "15"],
    correctAnswer: 2,
    explanation: "Multiply by 4: 3x = 36. Divide by 3: x = 12.",
    points: 1,
    skillKey: "fraction-equations",
  },
  {
    id: "v2-fraction-05",
    question: "Solve: x / 3 - 2 = 4",
    options: ["12", "15", "18", "21"],
    correctAnswer: 2,
    explanation: "Add 2: x / 3 = 6. Multiply by 3: x = 18.",
    points: 1,
    skillKey: "fraction-equations",
  },

  // WORD-PROBLEM TRANSLATION: 6 additional questions
  {
    id: "v2-word-01",
    question:
      "Twice a number increased by 5 is 19. What is the number?",
    options: ["5", "6", "7", "8"],
    correctAnswer: 2,
    explanation: "Write 2x + 5 = 19. Subtract 5 and divide by 2: x = 7.",
    points: 1,
    skillKey: "word-problem-translation",
  },
  {
    id: "v2-word-02",
    question:
      "Eight less than a number is 13. Which equation represents this?",
    options: ["8 - x = 13", "x + 8 = 13", "x - 8 = 13", "8x = 13"],
    correctAnswer: 2,
    explanation: "'Eight less than a number' means x - 8, so x - 8 = 13.",
    points: 1,
    skillKey: "word-problem-translation",
  },
  {
    id: "v2-word-03",
    question: "Three times a number is 27. What is the number?",
    options: ["6", "8", "9", "12"],
    correctAnswer: 2,
    explanation: "Write 3x = 27. Divide by 3: x = 9.",
    points: 1,
    skillKey: "word-problem-translation",
  },
  {
    id: "v2-word-04",
    question:
      "Four more than twice a person's age is 30. What is the person's age?",
    options: ["11", "12", "13", "14"],
    correctAnswer: 2,
    explanation: "Write 2x + 4 = 30. Subtract 4 and divide by 2: x = 13.",
    points: 1,
    skillKey: "word-problem-translation",
  },
  {
    id: "v2-word-05",
    question:
      "Three identical tickets cost 24 in total. If each ticket costs x, which equation represents the situation?",
    options: ["x + 3 = 24", "3x = 24", "x - 3 = 24", "24x = 3"],
    correctAnswer: 1,
    explanation: "Three tickets at x each cost 3x, so 3x = 24.",
    points: 1,
    skillKey: "word-problem-translation",
  },
  {
    id: "v2-word-06",
    question:
      "A number divided by 4 and then increased by 3 gives 10. What is the number?",
    options: ["20", "24", "28", "32"],
    correctAnswer: 2,
    explanation: "Write x / 4 + 3 = 10. Subtract 3 and multiply by 4: x = 28.",
    points: 1,
    skillKey: "word-problem-translation",
  },

  // CHECKING SOLUTIONS BY SUBSTITUTION: 5 additional questions
  {
    id: "v2-check-01",
    question: "Which value makes 2x + 3 = 15 true?",
    options: ["5", "6", "7", "8"],
    correctAnswer: 1,
    explanation: "Substitute 6: 2(6) + 3 = 12 + 3 = 15.",
    points: 1,
    skillKey: "checking-solutions",
  },
  {
    id: "v2-check-02",
    question: "Which value makes 3x - 4 = 11 true?",
    options: ["3", "4", "5", "6"],
    correctAnswer: 2,
    explanation: "Substitute 5: 3(5) - 4 = 15 - 4 = 11.",
    points: 1,
    skillKey: "checking-solutions",
  },
  {
    id: "v2-check-03",
    question: "Which value makes 5x + 2 = 22 true?",
    options: ["2", "3", "4", "5"],
    correctAnswer: 2,
    explanation: "Substitute 4: 5(4) + 2 = 20 + 2 = 22.",
    points: 1,
    skillKey: "checking-solutions",
  },
  {
    id: "v2-check-04",
    question: "Which value makes x / 2 + 6 = 10 true?",
    options: ["6", "7", "8", "9"],
    correctAnswer: 2,
    explanation: "Substitute 8: 8 / 2 + 6 = 4 + 6 = 10.",
    points: 1,
    skillKey: "checking-solutions",
  },
  {
    id: "v2-check-05",
    question: "Which value makes 4(x - 1) = 20 true?",
    options: ["4", "5", "6", "7"],
    correctAnswer: 2,
    explanation: "Substitute 6: 4(6 - 1) = 4 × 5 = 20.",
    points: 1,
    skillKey: "checking-solutions",
  },
];

export const grade8LinearEquationsAssessmentV2 = {
  assessmentKey: LINEAR_EQUATIONS_ASSESSMENT_KEY,
  assessmentVersion: LINEAR_EQUATIONS_ASSESSMENT_VERSION,
  gradeLevel: "Grade 8",
  subject: "Mathematics",
  topic: "Linear Equations",
  questions: [
    ...LEGACY_QUESTIONS,
    ...ADDITIONAL_QUESTIONS,
  ] satisfies VersionedAssessmentQuestion[],
};

export const LINEAR_EQUATIONS_SKILL_DEFINITIONS = [
  {
    key: "one-step-equations",
    label: "Solving one-step equations",
    questionCount: 8,
  },
  {
    key: "two-step-equations",
    label: "Solving two-step equations",
    questionCount: 8,
  },
  {
    key: "negative-number-equations",
    label: "Solving equations with negative numbers",
    questionCount: 6,
  },
  {
    key: "fraction-equations",
    label: "Solving equations involving fractions",
    questionCount: 6,
  },
  {
    key: "word-problem-translation",
    label: "Translating word problems into equations",
    questionCount: 8,
  },
  {
    key: "checking-solutions",
    label: "Checking solutions by substitution",
    questionCount: 6,
  },
] as const;
