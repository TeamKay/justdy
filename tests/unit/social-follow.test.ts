import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  headersMock,
  revalidatePathMock,
  notifyUsersMock,
  prismaMock,
} = vi.hoisted(() => ({
  authMock: {
    api: {
      getSession: vi.fn(),
    },
  },
  headersMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  notifyUsersMock: vi.fn(),
  prismaMock: {
    user: {
      findUnique: vi.fn(),
    },
    socialProfile: {
      findUnique: vi.fn(),
    },
    socialFollow: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    socialBlock: {
      findFirst: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({ headers: headersMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/lib/notifications", () => ({ notifyUsers: notifyUsersMock }));
vi.mock("@/lib/social/authorization-policy", () => ({
  evaluateSocialParticipationEligibility: vi.fn(() => ({ allowed: true })),
}));

import { createSocialFollow } from "@/app/actions/social-follow";

const session = { user: { id: "follower-123" } };

const eligibleUser = {
  id: "follower-123",
  status: "Active",
  emailVerified: true,
  socialProfile: {
    id: "profile-follower",
    username: "follower",
    status: "ACTIVE",
  },
};

const target = {
  id: "profile-target",
  username: "target",
  userId: "target-123",
  status: "ACTIVE",
  user: { status: "Active" },
};

function setupDefaults() {
  headersMock.mockResolvedValue(new Headers());
  authMock.api.getSession.mockResolvedValue(session);
  prismaMock.user.findUnique.mockResolvedValue(eligibleUser);
  prismaMock.socialProfile.findUnique.mockResolvedValue(target);
  prismaMock.socialBlock.findFirst.mockResolvedValue(null);
  prismaMock.socialFollow.findUnique.mockResolvedValue(null);
  prismaMock.socialFollow.create.mockResolvedValue({ id: "follow-123" });
  prismaMock.socialFollow.update.mockResolvedValue({ id: "follow-123" });
  notifyUsersMock.mockResolvedValue(undefined);
}

describe("social follow visibility policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaults();
  });

  it("immediately accepts a new follow regardless of the target's legacy privacy setting", async () => {
    const result = await createSocialFollow({ username: "target" });

    expect(result).toEqual({
      success: true,
      message: "You are now following this profile.",
      status: "ACCEPTED",
    });

    expect(prismaMock.socialFollow.create).toHaveBeenCalledWith({
      data: {
        followerId: "follower-123",
        followingId: "target-123",
        status: "ACCEPTED",
      },
    });

    expect(notifyUsersMock).toHaveBeenCalledWith(
      ["target-123"],
      expect.objectContaining({
        type: "SOCIAL_NEW_FOLLOWER",
        title: "You have a new follower",
        message: "@follower started following you.",
        href: "/profile/follower",
      }),
    );
  });

  it("upgrades an existing pending follow to accepted", async () => {
    prismaMock.socialFollow.findUnique.mockResolvedValue({
      id: "pending-follow-123",
      status: "PENDING",
    });

    const result = await createSocialFollow({ username: "target" });

    expect(result).toMatchObject({
      success: true,
      status: "ACCEPTED",
    });

    expect(prismaMock.socialFollow.update).toHaveBeenCalledWith({
      where: { id: "pending-follow-123" },
      data: { status: "ACCEPTED" },
    });

    expect(prismaMock.socialFollow.create).not.toHaveBeenCalled();
    expect(notifyUsersMock).toHaveBeenCalledWith(
      ["target-123"],
      expect.objectContaining({ type: "SOCIAL_NEW_FOLLOWER" }),
    );
  });

  it("prevents following and notification when either account has blocked the other", async () => {
    prismaMock.socialBlock.findFirst.mockResolvedValue({ id: "block-123" });

    const result = await createSocialFollow({ username: "target" });

    expect(result).toEqual({
      success: false,
      error: "This follow request cannot be completed.",
    });

    expect(prismaMock.socialFollow.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.socialFollow.create).not.toHaveBeenCalled();
    expect(prismaMock.socialFollow.update).not.toHaveBeenCalled();
    expect(notifyUsersMock).not.toHaveBeenCalled();
  });
});
