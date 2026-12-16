
export const MIN_WEEKLY_LEARNING_TARGET = 1;
export const MAX_WEEKLY_LEARNING_TARGET = 20;
export const DEFAULT_WEEKLY_LEARNING_TARGET = 5;

type ActivityRecord = {
  id: string;
  status: string;
  createdAt: Date;
  completedAt: Date | null;
};

type SessionRecord = {
  id: string;
  scheduledEnd: Date;
  endedAt: Date | null;
};

type ChallengeAttemptRecord = {
  id: string;
  submittedAt: Date;
};

export type WeeklyLearningProgress = {
  target: number;
  completed: number;
  remaining: number;
  percentage: number;
  weekStartsAt: Date;
  weekEndsAt: Date;
};

function getUtcMonday(date: Date): Date {
  const monday = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
    ),
  );

  const daysSinceMonday = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);

  return monday;
}

function isWithinWeek(date: Date, start: Date, end: Date): boolean {
  const timestamp = new Date(date).getTime();

  return (
    Number.isFinite(timestamp) &&
    timestamp >= start.getTime() &&
    timestamp < end.getTime()
  );
}

export function calculateWeeklyLearningProgress({
  activities,
  sessions,
  challengeAttempts,
  target,
  now = new Date(),
}: {
  activities: ActivityRecord[];
  sessions: SessionRecord[];
  challengeAttempts: ChallengeAttemptRecord[];
  target: number;
  now?: Date;
}): WeeklyLearningProgress {
  const safeTarget =
    Number.isInteger(target) &&
    target >= MIN_WEEKLY_LEARNING_TARGET &&
    target <= MAX_WEEKLY_LEARNING_TARGET
      ? target
      : DEFAULT_WEEKLY_LEARNING_TARGET;

  const weekStartsAt = getUtcMonday(now);
  const weekEndsAt = new Date(weekStartsAt);
  weekEndsAt.setUTCDate(weekEndsAt.getUTCDate() + 7);

  const completedActivities = activities.filter(
    (activity) =>
      activity.status.trim().toUpperCase() === "COMPLETED" &&
      isWithinWeek(
        activity.completedAt ?? activity.createdAt,
        weekStartsAt,
        weekEndsAt,
      ),
  ).length;

  const completedSessions = sessions.filter((session) =>
    isWithinWeek(
      session.endedAt ?? session.scheduledEnd,
      weekStartsAt,
      weekEndsAt,
    ),
  ).length;

  const completedChallenges = challengeAttempts.filter((attempt) =>
    isWithinWeek(attempt.submittedAt, weekStartsAt, weekEndsAt),
  ).length;

  const completed =
    completedActivities + completedSessions + completedChallenges;

  return {
    target: safeTarget,
    completed,
    remaining: Math.max(0, safeTarget - completed),
    percentage: Math.min(100, Math.round((completed / safeTarget) * 100)),
    weekStartsAt,
    weekEndsAt,
  };
}
