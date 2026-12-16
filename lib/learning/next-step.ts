export type LearningNextStepSession = {
  id: string;
  scheduledStart: Date;
  nextStep: string | null;
  needsPractice: string | null;
  service?: {
    title: string;
  } | null;
};

export type LearningNextStep = {
  source: "tutor_next_step" | "tutor_practice" | "general";
  message: string;
  lessonTitle: string | null;
  recordedAt: Date | null;
};

function cleanFeedback(value: string | null | undefined): string | null {
  const cleaned = value?.trim();
  return cleaned ? cleaned : null;
}

export function getLearningNextStep(
  sessions: LearningNextStepSession[],
): LearningNextStep {
  const latestFirst = [...sessions].sort(
    (a, b) =>
      new Date(b.scheduledStart).getTime() -
      new Date(a.scheduledStart).getTime(),
  );

  const nextStepSession = latestFirst.find(
    (session) => cleanFeedback(session.nextStep) !== null,
  );

  if (nextStepSession) {
    return {
      source: "tutor_next_step",
      message: cleanFeedback(nextStepSession.nextStep)!,
      lessonTitle: nextStepSession.service?.title ?? null,
      recordedAt: nextStepSession.scheduledStart,
    };
  }

  const practiceSession = latestFirst.find(
    (session) => cleanFeedback(session.needsPractice) !== null,
  );

  if (practiceSession) {
    return {
      source: "tutor_practice",
      message: cleanFeedback(practiceSession.needsPractice)!,
      lessonTitle: practiceSession.service?.title ?? null,
      recordedAt: practiceSession.scheduledStart,
    };
  }

  return {
    source: "general",
    message:
      "Review your recent learning activities and completed lessons to decide what you would like to practise next.",
    lessonTitle: null,
    recordedAt: null,
  };
}