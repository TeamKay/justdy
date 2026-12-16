
import { describe, expect, it } from "vitest";

import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";

const eligibleUser = {
  emailVerified: true,
  status: "Active",
  socialProfile: {
    status: "ACTIVE",
  },
};

describe("social participation authorization policy", () => {
  it("allows an active user with a verified email and active social profile", () => {
    expect(
      evaluateSocialParticipationEligibility(eligibleUser),
    ).toEqual({ allowed: true });
  });

  it("rejects a missing user", () => {
    expect(
      evaluateSocialParticipationEligibility(null),
    ).toEqual({
      allowed: false,
      reason: "ACCOUNT_NOT_FOUND",
    });
  });

  it("rejects an inactive account", () => {
    expect(
      evaluateSocialParticipationEligibility({
        ...eligibleUser,
        status: "Suspended",
      }),
    ).toEqual({
      allowed: false,
      reason: "ACCOUNT_INACTIVE",
    });
  });

  it("rejects an unverified email", () => {
    expect(
      evaluateSocialParticipationEligibility({
        ...eligibleUser,
        emailVerified: false,
      }),
    ).toEqual({
      allowed: false,
      reason: "EMAIL_UNVERIFIED",
    });
  });

  it("rejects a user without a social profile", () => {
    expect(
      evaluateSocialParticipationEligibility({
        ...eligibleUser,
        socialProfile: null,
      }),
    ).toEqual({
      allowed: false,
      reason: "SOCIAL_PROFILE_REQUIRED",
    });
  });

  it("rejects an inactive social profile", () => {
    expect(
      evaluateSocialParticipationEligibility({
        ...eligibleUser,
        socialProfile: {
          status: "RESTRICTED",
        },
      }),
    ).toEqual({
      allowed: false,
      reason: "SOCIAL_PROFILE_INACTIVE",
    });
  });

  it("returns a useful email-verification error", () => {
    const result = evaluateSocialParticipationEligibility({
      ...eligibleUser,
      emailVerified: false,
    });

    expect(getSocialParticipationError(result)).toBe(
      "Please verify your email address before participating.",
    );
  });

  it("does not require age or guardian-consent fields", () => {
    expect(
      evaluateSocialParticipationEligibility(eligibleUser),
    ).toEqual({ allowed: true });
  });
});
