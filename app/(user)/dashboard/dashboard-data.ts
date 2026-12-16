
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { syncLearningAchievements } from "@/lib/learning/achievements";
import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export type DailyChallengeAttemptRecord = {
  id: string;
  submittedAt: Date;
  isCorrect: boolean;
  score: number | null;
};

export type UserAchievementRecord = {
  id: string;
  achievementKey: string;
  earnedAt: Date;
  metadata: unknown;
};

export async function getDashboardData() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/auth?mode=signin");
  }

  const userId = session.user.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
     studentProfile: {
        select: {
          gradeLevel: true,
          weeklyLearningTarget: true,
        },
      },
      imageUrl: true,
      role: true,
      emailVerified: true,
      teachingProfile: {
        select: {
          verificationStatus: true,
          headline: true,
        },
      },
    },
  });

  if (!user) {
    redirect("/auth?mode=signin");
  }

  if (!user.emailVerified) {
    redirect(`/verify-request?email=${encodeURIComponent(user.email)}`);
  }

  const normalizedRole = String(user.role ?? "")
    .trim()
    .toUpperCase();

  const isTeacherAdmin = normalizedRole === "ADMIN";
  const isLearner = normalizedRole === "LEARNER";

  const now = new Date();

  /*
   * LEARNER DASHBOARD DATA
   *
   * Upcoming lessons are limited because they only power
   * the next-lessons section on the dashboard.
   */

  const learnerBookingsPromise = isLearner
    ? prisma.booking
        .findMany({
          where: {
            studentId: userId,
            endTime: {
              gt: now,
            },
            status: "Scheduled",
          },
          orderBy: {
            startTime: "asc",
          },
          take: 5,
          select: {
            id: true,
            startTime: true,
            endTime: true,
            subject: true,
            tutoringSession: {
              select: {
                id: true,
              },
            },
            gradeLevel: true,
            status: true,
            educator: {
              select: {
                id: true,
                name: true,
                imageUrl: true,
              },
            },
            service: {
              select: {
                id: true,
                title: true,
                durationMinutes: true,
                price: true,
                currency: true,
              },
            },
          },
        })
        .then((rows) =>
          rows.map(({ tutoringSession, ...booking }) => ({
            ...booking,
            tutoringSessionId: tutoringSession?.id ?? null,
          })),
        )
    : Promise.resolve([]);

  const teacherBookingsPromise = isTeacherAdmin
    ? prisma.booking.findMany({
        where: {
          educatorId: userId,
          endTime: {
            gt: now,
          },
          status: {
            in: ["Scheduled", "PendingPayment"],
          },
        },
        orderBy: {
          startTime: "asc",
        },
        take: 5,
        select: {
          id: true,
          startTime: true,
          endTime: true,
          subject: true,
          gradeLevel: true,
          status: true,
          student: {
            select: {
              id: true,
              name: true,
              imageUrl: true,
            },
          },
          service: {
            select: {
              id: true,
              title: true,
              durationMinutes: true,
              price: true,
              currency: true,
            },
          },
        },
      })
    : Promise.resolve([]);

  /*
   * Learning activity history.
   *
   * Only learner records are loaded here. The progress page uses
   * these records for completion counts, scores, and weekly trends.
   */
  const learningActivitiesPromise = isLearner
    ? prisma.learningActivity.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 365,
        select: {
          id: true,
          metadata: true,
          answers: true,
          activityType: true,
          status: true,
          score: true,
          maxScore: true,
          createdAt: true,
          completedAt: true,
        },
      })
    : Promise.resolve([]);

  /*
   * Daily challenge history.
   *
   * Both correct and incorrect submissions count as genuine
   * learning participation for streak calculations.
   */
  const dailyChallengeAttemptsPromise = isLearner
    ? prisma.dailyChallengeAttempt.findMany({
        where: {
          userId,
        },
        orderBy: {
          submittedAt: "desc",
        },
        take: 365,
        select: {
          id: true,
          submittedAt: true,
          isCorrect: true,
          score: true,
        },
      })
    : Promise.resolve([]);

  /*
   * Completed tutoring sessions.
   *
   * Learners receive a larger history for their progress page.
   * Teachers/admins retain a smaller recent history.
   */
  const completedSessionsPromise = prisma.tutoringSession.findMany({
    where: {
      OR: [
        ...(isLearner ? [{ learnerId: userId }] : []),
        ...(isTeacherAdmin ? [{ educatorId: userId }] : []),
      ],
      status: "COMPLETED",
    },
    orderBy: {
      scheduledStart: "desc",
    },
    take: isLearner ? 365 : 6,
    select: {
      id: true,
      scheduledStart: true,
      scheduledEnd: true,
      topic: true,
      endedAt: true,
      topicsCovered: true,
      strengths: true,
      needsPractice: true,
      nextStep: true,
      tutorNotes: true,
      learnerOutcome: true,
      learner: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
        },
      },
      educator: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
        },
      },
      service: {
        select: {
          id: true,
          title: true,
          subject: true,
        },
      },
    },
  });

  /*
   * TEACHER/ADMIN DATA
   */

  const latestPayoutPromise = isTeacherAdmin
    ? prisma.payout.findFirst({
        where: {
          educatorId: userId,
        },
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          amount: true,
          netAmount: true,
          status: true,
          createdAt: true,
        },
      })
    : Promise.resolve(null);

  const adminStatsPromise = isTeacherAdmin
    ? Promise.all([
        prisma.user.count(),

        prisma.teachingProfile.count({
          where: {
            verificationStatus: "Pending",
          },
        }),

        prisma.booking.count(),

        prisma.booking.count({
          where: {
            status: "Scheduled",
          },
        }),

        prisma.tutoringSession.count({
          where: {
            status: "COMPLETED",
          },
        }),

        prisma.payout.count({
          where: {
            educatorId: userId,
          },
        }),
      ]).then(
        ([
          totalUsers,
          pendingTeacherApprovals,
          totalBookings,
          scheduledBookings,
          completedSessions,
          payoutCount,
        ]) => ({
          totalUsers,
          pendingTeacherApprovals,
          totalBookings,
          scheduledBookings,
          completedSessions,
          payoutCount,
        }),
      )
    : Promise.resolve(null);

  /*
   * LOAD DASHBOARD DATA
   */

  const [
    learnerBookings,
    teacherBookings,
    learningActivities,
    completedSessions,
    dailyChallengeAttempts,
    latestPayout,
    adminStats,
  ] = await Promise.all([
    learnerBookingsPromise,
    teacherBookingsPromise,
    learningActivitiesPromise,
    completedSessionsPromise,
    dailyChallengeAttemptsPromise,
    latestPayoutPromise,
    adminStatsPromise,
  ]);

  /*
   * PERSISTENT LEARNING ACHIEVEMENTS
   *
   * Reconcile eligible achievements for learners and persist
   * newly earned records in user_achievement.
   *
   * The achievement service uses skipDuplicates to prevent
   * the same user from earning the same achievement twice.
   */
 const userAchievements = isLearner
  ? await syncLearningAchievements(userId)
  : [];

  return {
   account: {
    name: user.name ?? "there",
    email: user.email,
    imageUrl: user.imageUrl,
    isLearner,
    isTeacherAdmin,
    hasLearningProfile: Boolean(user.studentProfile?.gradeLevel?.trim()),
    weeklyLearningTarget:
      user.studentProfile?.weeklyLearningTarget ?? 5,
    teachingVerification:
      user.teachingProfile?.verificationStatus ?? null,
    teachingHeadline: user.teachingProfile?.headline ?? null,
  },

    learnerUpcoming: learnerBookings,
    teacherUpcoming: teacherBookings,

    completedSessions,
    learningActivities,
    dailyChallengeAttempts:
      dailyChallengeAttempts as DailyChallengeAttemptRecord[],

    userAchievements,
    latestPayout,
    adminStats,
    weeklyLearningTarget:
  user.studentProfile?.weeklyLearningTarget ?? 5,

    // These remain empty because the current dashboard source
    // does not populate client-growth or recent-client records yet.
    clientGrowth: [],
    recentClients: [],
  };
}
