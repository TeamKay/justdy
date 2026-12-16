
export type SocialParticipationUser = {
  emailVerified: boolean;
  status: string;
  socialProfile: {
    status: string;
  } | null;
} | null;

export type SocialParticipationDenial =
  | "ACCOUNT_NOT_FOUND"
  | "ACCOUNT_INACTIVE"
  | "EMAIL_UNVERIFIED"
  | "SOCIAL_PROFILE_REQUIRED"
  | "SOCIAL_PROFILE_INACTIVE";

export type SocialParticipationResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: SocialParticipationDenial;
    };

/**
 * Central policy for actions that change or contribute
 * to the Justdy social community.
 *
 * Public browsing is deliberately not governed by this policy.
 * Age assurance and guardian consent are not enforced in this release.
 */
export function evaluateSocialParticipationEligibility(
  user: SocialParticipationUser,
): SocialParticipationResult {
  if (!user) {
    return {
      allowed: false,
      reason: "ACCOUNT_NOT_FOUND",
    };
  }

  if (user.status !== "Active") {
    return {
      allowed: false,
      reason: "ACCOUNT_INACTIVE",
    };
  }

  if (!user.emailVerified) {
    return {
      allowed: false,
      reason: "EMAIL_UNVERIFIED",
    };
  }

  if (!user.socialProfile) {
    return {
      allowed: false,
      reason: "SOCIAL_PROFILE_REQUIRED",
    };
  }

  if (user.socialProfile.status !== "ACTIVE") {
    return {
      allowed: false,
      reason: "SOCIAL_PROFILE_INACTIVE",
    };
  }

  return { allowed: true };
}

export function getSocialParticipationError(
  result: SocialParticipationResult,
): string | null {
  if (result.allowed) return null;

  switch (result.reason) {
    case "ACCOUNT_NOT_FOUND":
      return "Your account could not be found.";

    case "ACCOUNT_INACTIVE":
      return "Your account is not active.";

    case "EMAIL_UNVERIFIED":
      return "Please verify your email address before participating.";

    case "SOCIAL_PROFILE_REQUIRED":
      return "Create your social profile before participating.";

    case "SOCIAL_PROFILE_INACTIVE":
      return "Your social profile is not active.";
  }
}
