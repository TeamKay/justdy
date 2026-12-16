
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, viewerMock, accessMock } = vi.hoisted(() => ({
  prismaMock: {
    socialProfile: {
      findFirst: vi.fn(),
    },
    socialBlock: {
      findFirst: vi.fn(),
    },
    socialFollow: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    socialPost: {
      findMany: vi.fn(),
    },
  },
  viewerMock: {
    getSocialFeedViewer: vi.fn(),
  },
  accessMock: {
    visibleSocialPostWhere: vi.fn(),
    publicSocialPostWhere: {
      status: "PUBLISHED",
      visibility: "PUBLIC",
      author: {
        is: {
          status: "Active",
          socialProfile: {
            is: {
              status: "ACTIVE",
            },
          },
        },
      },
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("@/lib/social/feed", () => ({
  getSocialFeedViewer: viewerMock.getSocialFeedViewer,
}));

vi.mock("@/lib/social/access", () => ({
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));

import { getSocialProfilePageData } from "@/lib/social/profile";

const publicProfile = {
  id: "profile-1",
  userId: "author-1",
  username: "author",
  displayName: "Author Name",
  bio: "Learning every day.",
  isPrivate: false,
  user: {
    id: "author-1",
    name: "Author",
    imageUrl: "https://example.com/avatar.jpg",
  },
};

const guestViewer = {
  id: "",
  isAuthenticated: false,
  hasActiveSocialProfile: false,
  canParticipate: false,
  participationMessage: null,
};

const eligibleViewer = {
  id: "viewer-1",
  isAuthenticated: true,
  hasActiveSocialProfile: true,
  canParticipate: true,
  participationMessage: null,
};

describe("social profile access", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    viewerMock.getSocialFeedViewer.mockResolvedValue(guestViewer);
    prismaMock.socialProfile.findFirst.mockResolvedValue(publicProfile);
    prismaMock.socialBlock.findFirst.mockResolvedValue(null);
    prismaMock.socialFollow.findUnique.mockResolvedValue(null);
    prismaMock.socialFollow.findMany.mockResolvedValue([]);
    prismaMock.socialPost.findMany.mockResolvedValue([]);

    accessMock.visibleSocialPostWhere.mockReturnValue({
      visibleToViewer: true,
    });
  });

  it("rejects an empty or excessively long username before querying", async () => {
    expect(await getSocialProfilePageData("")).toBeNull();
    expect(await getSocialProfilePageData("a".repeat(51))).toBeNull();

    expect(prismaMock.socialProfile.findFirst).not.toHaveBeenCalled();
  });

  it("normalizes a username and allows public posts for a guest", async () => {
    const result = await getSocialProfilePageData(" @author ");

    expect(result?.profile.username).toBe("author");
    expect(result?.canViewProfileDetails).toBe(true);

    expect(prismaMock.socialProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          username: "author",
          status: "ACTIVE",
        }),
      }),
    );

    expect(prismaMock.socialPost.findMany).toHaveBeenCalledOnce();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
      AND: [
        accessMock.publicSocialPostWhere,
        { authorId: "author-1" },
      ],
    });

    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("allows a guest to see profile details regardless of the legacy privacy flag", async () => {
    prismaMock.socialProfile.findFirst.mockResolvedValue({
      ...publicProfile,
      isPrivate: true,
    });

    const result = await getSocialProfilePageData("author");

    expect(result?.canViewProfileDetails).toBe(true);
    expect(result?.profile.displayName).toBe("Author Name");
    expect(result?.profile.bio).toBe("Learning every day.");
    expect(result?.profile.name).toBe("Author");
    expect(result?.profile.imageUrl).toBe("https://example.com/avatar.jpg");

    expect(prismaMock.socialPost.findMany).toHaveBeenCalledOnce();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
      AND: [
        accessMock.publicSocialPostWhere,
        { authorId: "author-1" },
      ],
    });

    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("allows a pending follower to see profile details while preserving pending follow status", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue(eligibleViewer);
    prismaMock.socialProfile.findFirst.mockResolvedValue({
      ...publicProfile,
      isPrivate: true,
    });
    prismaMock.socialFollow.findUnique.mockResolvedValue({
      status: "PENDING",
    });

    const result = await getSocialProfilePageData("author");

    expect(result?.followStatus).toBe("PENDING");
    expect(result?.isAcceptedFollower).toBe(false);
    expect(result?.canViewProfileDetails).toBe(true);
    expect(result?.canCancelRequest).toBe(true);

    expect(result?.profile.displayName).toBe("Author Name");
    expect(result?.profile.bio).toBe("Learning every day.");
    expect(result?.profile.name).toBe("Author");
    expect(result?.profile.imageUrl).toBe("https://example.com/avatar.jpg");

    expect(prismaMock.socialPost.findMany).toHaveBeenCalledOnce();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
      AND: [
        { visibleToViewer: true },
        { authorId: "author-1" },
      ],
    });

    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith(
      "viewer-1",
    );
  });

  it("allows an accepted follower to view permitted private-profile posts", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue(eligibleViewer);
    prismaMock.socialProfile.findFirst.mockResolvedValue({
      ...publicProfile,
      isPrivate: true,
    });
    prismaMock.socialFollow.findUnique.mockResolvedValue({
      status: "ACCEPTED",
    });

    const result = await getSocialProfilePageData("author");

    expect(result?.isAcceptedFollower).toBe(true);
    expect(result?.canViewProfileDetails).toBe(true);
    expect(result?.profile.bio).toBe("Learning every day.");
    expect(result?.profile.displayName).toBe("Author Name");
    expect(result?.profile.name).toBe("Author");
    expect(result?.profile.imageUrl).toBe(
      "https://example.com/avatar.jpg",
    );

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
      AND: [
        { visibleToViewer: true },
        { authorId: "author-1" },
      ],
    });

    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith(
      "viewer-1",
    );
  });

  it("hides a profile when either account has blocked the other", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue(eligibleViewer);
    prismaMock.socialBlock.findFirst.mockResolvedValue({ id: "block-1" });

    const result = await getSocialProfilePageData("author");

    expect(result).toBeNull();
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
    expect(prismaMock.socialFollow.findMany).not.toHaveBeenCalled();
  });

  it("retrieves incoming pending requests only for the eligible profile owner", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue({
      ...eligibleViewer,
      id: "author-1",
    });

    prismaMock.socialFollow.findMany.mockResolvedValue([
      {
        id: "request-1",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        follower: {
          name: "Follower",
          imageUrl: null,
          socialProfile: {
            username: "follower",
            displayName: "Follower Name",
          },
        },
      },
    ]);

    const result = await getSocialProfilePageData("author");

    expect(result?.isOwner).toBe(true);
    expect(result?.incomingRequests).toHaveLength(1);

    expect(prismaMock.socialFollow.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          followingId: "author-1",
          status: "PENDING",
          follower: {
            is: {
              status: "Active",
              socialProfile: {
                is: { status: "ACTIVE" },
              },
            },
          },
        },
      }),
    );
  });

  it("does not retrieve incoming requests for another viewer", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue(eligibleViewer);

    await getSocialProfilePageData("author");

    expect(prismaMock.socialFollow.findMany).not.toHaveBeenCalled();
  });
});
