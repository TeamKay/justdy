import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, participationMock, cacheMock } = vi.hoisted(
  () => ({
    authMock: {
      api: { getSession: vi.fn() },
    },
    prismaMock: {
      socialProfile: {
        update: vi.fn(),
      },
    },
    participationMock: {
      requireSocialParticipation: vi.fn(),
    },
    cacheMock: {
      revalidatePath: vi.fn(),
    },
  }),
);

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("next/cache", () => ({
  revalidatePath: cacheMock.revalidatePath,
}));

vi.mock("@/lib/social/require-social-participation", () => ({
  requireSocialParticipation: participationMock.requireSocialParticipation,
}));

import { updateSocialProfilePrivacy } from "@/app/actions/social-profile";

const session = {
  user: { id: "current-user-123" },
};

describe("social profile privacy action", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.api.getSession.mockResolvedValue(session);

    participationMock.requireSocialParticipation.mockResolvedValue({
      allowed: true,
      userId: "current-user-123",
    });

    prismaMock.socialProfile.update.mockResolvedValue({
      username: "currentmember",
      isPrivate: false,
    });
  });

  it("rejects unauthenticated users", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const result = await updateSocialProfilePrivacy({
      isPrivate: false,
    });

    expect(result).toEqual({
      success: false,
      error: "You must be signed in to change profile privacy.",
    });

    expect(
      participationMock.requireSocialParticipation,
    ).not.toHaveBeenCalled();

    expect(prismaMock.socialProfile.update).not.toHaveBeenCalled();
  });

  it("rejects invalid privacy values", async () => {
    const result = await updateSocialProfilePrivacy({
      isPrivate: "false",
    });

    expect(result).toEqual({
      success: false,
      error: "Choose a valid profile privacy setting.",
    });

    expect(
      participationMock.requireSocialParticipation,
    ).not.toHaveBeenCalled();

    expect(prismaMock.socialProfile.update).not.toHaveBeenCalled();
  });

  it("rejects users who fail social participation eligibility", async () => {
    participationMock.requireSocialParticipation.mockResolvedValue({
      allowed: false,
      error: "Please verify your email address before participating.",
    });

    const result = await updateSocialProfilePrivacy({
      isPrivate: false,
    });

    expect(result).toEqual({
      success: false,
      error: "Please verify your email address before participating.",
    });

    expect(
      participationMock.requireSocialParticipation,
    ).toHaveBeenCalledWith("current-user-123");

    expect(prismaMock.socialProfile.update).not.toHaveBeenCalled();
  });

  it("updates only the authenticated user's profile, ignoring a supplied userId", async () => {
    const result = await updateSocialProfilePrivacy({
      isPrivate: false,
      userId: "another-users-id",
    });

    expect(result).toEqual({
      success: true,
      profile: {
        username: "currentmember",
        isPrivate: false,
      },
    });

    expect(prismaMock.socialProfile.update).toHaveBeenCalledWith({
      where: {
        userId: "current-user-123",
      },
      data: {
        isPrivate: false,
      },
      select: {
        username: true,
        isPrivate: true,
      },
    });
  });

  it("keeps a profile public when the legacy action receives a private request", async () => {
    prismaMock.socialProfile.update.mockResolvedValue({
      username: "currentmember",
      isPrivate: false,
    });

    const result = await updateSocialProfilePrivacy({
      isPrivate: true,
    });

    expect(result).toEqual({
      success: true,
      profile: {
        username: "currentmember",
        isPrivate: false,
      },
    });

    expect(prismaMock.socialProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "current-user-123",
        },
        data: {
          isPrivate: false,
        },
      }),
    );
  });

  it("revalidates community and settings paths after a successful update", async () => {
    await updateSocialProfilePrivacy({
      isPrivate: false,
    });

    expect(cacheMock.revalidatePath).toHaveBeenCalledWith("/");
    expect(cacheMock.revalidatePath).toHaveBeenCalledWith(
      "/profile/currentmember",
    );
    expect(cacheMock.revalidatePath).toHaveBeenCalledWith("/settings");
    expect(cacheMock.revalidatePath).toHaveBeenCalledWith(
      "/dashboard/settings",
    );
  });
});
