
import prisma from "@/lib/prisma";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";

export async function requireSocialParticipation(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      status: true,
      emailVerified: true,
      socialProfile: {
        select: {
          status: true,
        },
      },
    },
  });

  const eligibility = evaluateSocialParticipationEligibility(user);
  const error = getSocialParticipationError(eligibility);

  if (error) {
    return {
      allowed: false as const,
      error,
    };
  }

    if (!user) {
    return {
      allowed: false as const,
      error: "Your account could not be found.",
    };
  }

  return {
    allowed: true as const,
    userId: user.id,
  };
}
