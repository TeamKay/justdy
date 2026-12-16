
export type LearningActivityRecord = {
  status: string;
  completedAt: Date | null;
  createdAt: Date;
};

export type CompletedTutoringSessionRecord = {
  endedAt: Date | null;
  scheduledEnd: Date;
};

export type DailyChallengeAttemptRecord = {
  submittedAt: Date;
};

/**
 * Produces a UTC calendar-day key, independent of the server's timezone.
 */
export function getUtcDateKey(date: Date | string): string {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) {
    throw new Error("Invalid date supplied to getUtcDateKey.");
  }

  return value.toISOString().slice(0, 10);
}

/**
 * Returns the consecutive learning-day streak.
 *
 * A streak is current if the learner has recorded activity today
 * or yesterday, using UTC calendar days.
 */
export function calculateCurrentStreak(
  activeDates: Iterable<string>,
  now: Date = new Date(),
): number {
  if (Number.isNaN(now.getTime())) {
    throw new Error("Invalid current date supplied to calculateCurrentStreak.");
  }

  const dates = new Set(activeDates);

  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  const todayKey = getUtcDateKey(today);

  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  let cursor = dates.has(todayKey) ? today : yesterday;

  if (!dates.has(getUtcDateKey(cursor))) {
    return 0;
  }

  let streak = 0;

  while (dates.has(getUtcDateKey(cursor))) {
    streak += 1;

    cursor = new Date(cursor);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return streak;
}

/**
 * Combines qualifying learning records into unique UTC calendar dates.
 *
 * Only completed activities count. Daily challenge submissions count
 * whether the submitted answer was correct or incorrect.
 */
export function getLearningDateKeys({
  activities,
  sessions,
  challengeAttempts,
}: {
  activities: LearningActivityRecord[];
  sessions: CompletedTutoringSessionRecord[];
  challengeAttempts: DailyChallengeAttemptRecord[];
}): Set<string> {
  const dates = new Set<string>();

  for (const activity of activities) {
    if (activity.status.trim().toUpperCase() !== "COMPLETED") {
      continue;
    }

    dates.add(
      getUtcDateKey(activity.completedAt ?? activity.createdAt),
    );
  }

  for (const session of sessions) {
    dates.add(getUtcDateKey(session.endedAt ?? session.scheduledEnd));
  }

  for (const attempt of challengeAttempts) {
    dates.add(getUtcDateKey(attempt.submittedAt));
  }

  return dates;
}
