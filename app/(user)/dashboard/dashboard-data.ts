
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { syncLearningAchievements } from "@/lib/learning/achievements";
import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";
import {
  CAPABILITIES,
  hasCapability,
} from "@/lib/auth/capabilities";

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
      imageUrl: true,
      role: true,
      status: true,
      emailVerified: true,

      studentProfile: {
        select: {
          gradeLevel: true,
          weeklyLearningTarget: true,
        },
      },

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
    redirect(
      `/verify-request?email=${encodeURIComponent(user.email)}`,
    );
  }

  const normalizedRole = String(user.role ?? "")
    .trim()
    .toUpperCase();

  const isAdmin = normalizedRole === "ADMIN";

  /*
   * ACCOUNT CAPABILITIES
   *
   * Every active account can learn.
   *
   * Teaching requires an eligible role and a verified
   * TeachingProfile.
   *
   * Payouts require a verified TUTOR account.
   *
   * The capability service also checks that the account
   * is active.
   */

  const [isLearner, isTeacher, canReceivePayouts] =
    await Promise.all([
      hasCapability(userId, CAPABILITIES.LEARN),
      hasCapability(userId, CAPABILITIES.TEACH),
      hasCapability(userId, CAPABILITIES.RECEIVE_PAYOUTS),
    ]);

  // An inactive account has no learner capability.
  if (!isLearner) {
    redirect("/auth?mode=signin");
  }

  const now = new Date();

  /*
   * LEARNER DASHBOARD DATA
   *
   * Every active account can access learner information,
   * independently of its application role.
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

  /*
   * TEACHER BOOKINGS
   *
   * Only accounts with verified teaching capability
   * can load their educator bookings.
   */

  const teacherBookingsPromise = isTeacher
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
   * LEARNING ACTIVITY HISTORY
   *
   * Available to every active account.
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
   * DAILY CHALLENGE HISTORY
   *
   * Both correct and incorrect submissions count as
   * genuine learning participation for streak calculations.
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
   * COMPLETED LEARNER SESSIONS
   *
   * Only sessions where this account participated
   * as the learner are returned.
   */

  const learnerCompletedSessionsPromise = isLearner
    ? prisma.tutoringSession.findMany({
        where: {
          learnerId: userId,
          status: "COMPLETED",
        },
        orderBy: {
          scheduledStart: "desc",
        },
        take: 365,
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
      })
    : Promise.resolve([]);

  /*
   * COMPLETED TEACHER SESSIONS
   *
   * Only sessions where this account participated
   * as the educator are returned.
   *
   * This is deliberately separate from learner sessions.
   * An account with both capabilities must not have its
   * learner sessions counted as teaching work.
   */

  const teacherCompletedSessionsPromise = isTeacher
    ? prisma.tutoringSession.findMany({
        where: {
          educatorId: userId,
          status: "COMPLETED",
        },
        orderBy: {
          scheduledStart: "desc",
        },
        take: 6,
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
      })
    : Promise.resolve([]);

  /*
   * PAYOUT DATA
   *
   * Payout information is restricted to accounts
   * with RECEIVE_PAYOUTS capability.
   */

  const latestPayoutPromise = canReceivePayouts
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

  /*
   * ADMINISTRATIVE STATISTICS
   *
   * These statistics are exclusively for administrators.
   * They are not used to determine teaching access.
   */

  const adminStatsPromise = isAdmin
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
    learnerCompletedSessions,
    teacherCompletedSessions,
    dailyChallengeAttempts,
    latestPayout,
    adminStats,
  ] = await Promise.all([
    learnerBookingsPromise,
    teacherBookingsPromise,
    learningActivitiesPromise,
    learnerCompletedSessionsPromise,
    teacherCompletedSessionsPromise,
    dailyChallengeAttemptsPromise,
    latestPayoutPromise,
    adminStatsPromise,
  ]);

  /*
   * PERSISTENT LEARNING ACHIEVEMENTS
   *
   * Reconcile and persist eligible learning achievements.
   */

  const userAchievements = isLearner
    ? await syncLearningAchievements(userId)
    : [];

  /*
   * RETURN DASHBOARD DATA
   */

  return {
    account: {
      name: user.name ?? "there",
      email: user.email,
      imageUrl: user.imageUrl,

      // Independent account capabilities.
      isLearner,
      isTeacher,
      isAdmin,

      // Temporary compatibility alias.
      // New code should use isTeacher or isAdmin directly.
      isTeacherAdmin: isTeacher,

      hasLearningProfile: Boolean(
        user.studentProfile?.gradeLevel?.trim(),
      ),

      weeklyLearningTarget:
        user.studentProfile?.weeklyLearningTarget ?? 5,

      teachingVerification:
        user.teachingProfile?.verificationStatus ?? null,

      teachingHeadline:
        user.teachingProfile?.headline ?? null,
    },

    learnerUpcoming: learnerBookings,
    teacherUpcoming: teacherBookings,

    // Role-specific completed-session collections.
    learnerCompletedSessions,
    teacherCompletedSessions,

    // Temporary compatibility alias for existing consumers.
    // New dashboard code should use the role-specific fields.
    completedSessions: learnerCompletedSessions,

    learningActivities,

    dailyChallengeAttempts:
      dailyChallengeAttempts as DailyChallengeAttemptRecord[],

    userAchievements,

    latestPayout,
    adminStats,

    weeklyLearningTarget:
      user.studentProfile?.weeklyLearningTarget ?? 5,

    // These remain empty until their data sources are implemented.
    clientGrowth: [],
    recentClients: [],
  };
}
