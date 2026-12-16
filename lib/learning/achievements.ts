
import prisma from "@/lib/prisma";
import { getUtcDateKey } from "@/lib/learning/streaks";

export const LEARNING_ACHIEVEMENTS = [
  {
    key: "FIRST_STEPS",
    title: "First Steps",
    description: "Complete your first learning activity.",
  },
  {
    key: "FIRST_LESSON",
    title: "First Lesson",
    description: "Complete your first tutoring session.",
  },
  {
    key: "LEARNING_EXPLORER",
    title: "Learning Explorer",
    description: "Complete five learning activities.",
  },
  {
    key: "LESSON_CHAMPION",
    title: "Lesson Champion",
    description: "Complete five tutoring sessions.",
  },
  {
    key: "KNOWLEDGE_CHECK",
    title: "Knowledge Check",
    description: "Receive your first recorded learning score.",
  },
  {
    key: "STREAK_3",
    title: "Three-Day Streak",
    description: "Learn for three consecutive days.",
  },
  {
    key: "STREAK_7",
    title: "Seven-Day Streak",
    description: "Learn for seven consecutive days.",
  },
  {
    key: "STREAK_30",
    title: "Thirty-Day Streak",
    description: "Learn for thirty consecutive days.",
  },
] as const;

export type AchievementKey =
  (typeof LEARNING_ACHIEVEMENTS)[number]["key"];

type ActivityRecord = {
  status: string;
  createdAt: Date;
  completedAt: Date | null;
  score: number | null;
  maxScore: number | null;
};

type SessionRecord = {
  endedAt: Date | null;
  scheduledEnd: Date;
};

type ChallengeAttemptRecord = {
  submittedAt: Date;
};

export type AchievementCandidate = {
  achievementKey: AchievementKey;
  earnedAt: Date;
  metadata: Record<string, string | number>;
};

function getNthDate(dates: Date[], position: number): Date | null {
  const sorted = [...dates].sort(
    (a, b) => a.getTime() - b.getTime(),
  );

  return sorted[position - 1] ?? null;
}

/**
 * Finds the first date on which a consecutive-day streak
 * reached the requested threshold.
 */
function getStreakMilestoneDate(
  activeDates: Iterable<string>,
  threshold: number,
): Date | null {
  const dates = [...new Set(activeDates)].sort();

  let streak = 0;
  let previousDay: number | null = null;

  for (const key of dates) {
    const currentDay = Date.parse(`${key}T00:00:00.000Z`);

    const consecutive =
      previousDay !== null &&
      currentDay - previousDay === 86_400_000;

    streak = consecutive ? streak + 1 : 1;

    if (streak === threshold) {
      return new Date(currentDay);
    }

    previousDay = currentDay;
  }

  return null;
}

/**
 * Calculates achievements from genuine learning records.
 * Unfinished activities and dashboard visits are not counted.
 */
export function buildEligibleLearningAchievements({
  activities,
  sessions,
  challengeAttempts,
}: {
  activities: ActivityRecord[];
  sessions: SessionRecord[];
  challengeAttempts: ChallengeAttemptRecord[];
}): AchievementCandidate[] {
  const completedActivities = activities.filter(
    (activity) =>
      activity.status.trim().toUpperCase() === "COMPLETED",
  );

  const activityDates = completedActivities.map(
    (activity) => activity.completedAt ?? activity.createdAt,
  );

  const completedSessionDates = sessions.map(
    (session) => session.endedAt ?? session.scheduledEnd,
  );

  const scoredActivityDates = completedActivities
    .filter(
      (activity) =>
        activity.score !== null &&
        activity.maxScore !== null &&
        Number(activity.maxScore) > 0,
    )
    .map(
      (activity) => activity.completedAt ?? activity.createdAt,
    );

  const activeDates = new Set([
    ...activityDates.map(getUtcDateKey),
    ...completedSessionDates.map(getUtcDateKey),
    ...challengeAttempts.map((attempt) =>
      getUtcDateKey(attempt.submittedAt),
    ),
  ]);

  const candidates: AchievementCandidate[] = [];

  function add(
    achievementKey: AchievementKey,
    earnedAt: Date | null,
    metadata: Record<string, string | number> = {},
  ) {
    if (!earnedAt) return;

    candidates.push({
      achievementKey,
      earnedAt,
      metadata,
    });
  }

  add("FIRST_STEPS", getNthDate(activityDates, 1), {
    completedActivities: 1,
  });

  add("FIRST_LESSON", getNthDate(completedSessionDates, 1), {
    completedSessions: 1,
  });

  add("LEARNING_EXPLORER", getNthDate(activityDates, 5), {
    completedActivities: 5,
  });

  add("LESSON_CHAMPION", getNthDate(completedSessionDates, 5), {
    completedSessions: 5,
  });

  add("KNOWLEDGE_CHECK", getNthDate(scoredActivityDates, 1), {
    scoredActivities: 1,
  });

  add("STREAK_3", getStreakMilestoneDate(activeDates, 3), {
    streakDays: 3,
  });

  add("STREAK_7", getStreakMilestoneDate(activeDates, 7), {
    streakDays: 7,
  });

  add("STREAK_30", getStreakMilestoneDate(activeDates, 30), {
    streakDays: 30,
  });

  return candidates;
}

/**
 * Retrieves the learner's complete, lightweight achievement history.
 *
 * This is intentionally independent of dashboard pagination and
 * dashboard display limits. Only fields needed for achievements
 * are retrieved.
 */
async function getCompleteLearningHistory(userId: string) {
  const [activities, sessions, challengeAttempts] = await Promise.all([
    prisma.learningActivity.findMany({
      where: {
        userId,
        status: "COMPLETED",
      },
      select: {
        status: true,
        createdAt: true,
        completedAt: true,
        score: true,
        maxScore: true,
      },
    }),

    prisma.tutoringSession.findMany({
      where: {
        learnerId: userId,
        status: "COMPLETED",
      },
      select: {
        endedAt: true,
        scheduledEnd: true,
      },
    }),

    prisma.dailyChallengeAttempt.findMany({
      where: {
        userId,
      },
      select: {
        submittedAt: true,
      },
    }),
  ]);

  return {
    activities,
    sessions,
    challengeAttempts,
  };
}

/**
 * Reconciles all eligible achievements with persistent records.
 *
 * Existing earned dates are preserved because duplicate keys are
 * skipped rather than overwritten.
 */
export async function syncLearningAchievements(userId: string) {
  const history = await getCompleteLearningHistory(userId);

  const candidates = buildEligibleLearningAchievements(history);

  if (candidates.length > 0) {
    await prisma.userAchievement.createMany({
      data: candidates.map((candidate) => ({
        userId,
        achievementKey: candidate.achievementKey,
        earnedAt: candidate.earnedAt,
        metadata: candidate.metadata,
      })),
      skipDuplicates: true,
    });
  }

  return prisma.userAchievement.findMany({
    where: { userId },
    orderBy: { earnedAt: "asc" },
    select: {
      id: true,
      achievementKey: true,
      earnedAt: true,
      metadata: true,
    },
  });
}
