
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, accessMock } = vi.hoisted(() => ({
  authMock: {
    api: {
      getSession: vi.fn(),
    },
  },
  prismaMock: {
    user: {
      findUnique: vi.fn(),
    },
    socialPost: {
      findMany: vi.fn(),
    },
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

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("@/lib/social/access", () => ({
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));

import {
  getSocialFeedPosts,
  getSocialFeedViewer,
} from "@/lib/social/feed";

const activeSession = {
  user: {
    id: "learner-123",
  },
};

const activeUser = {
  id: "learner-123",
  name: "Learner",
  imageUrl: "/learner.jpg",
  status: "Active",
  emailVerified: true,
  socialProfile: {
    status: "ACTIVE",
    username: "learner",
  },
};

const publicFeedPost = {
  id: "post-123",
  content: "A public learning post",
  visibility: "PUBLIC",
  layout: "TEXT_TOP",
  postType: "GENERAL",
  publishedAt: new Date("2026-12-01T10:00:00.000Z"),
  createdAt: new Date("2026-12-01T09:00:00.000Z"),
  commentsEnabled: true,
  author: {
    id: "author-123",
    name: "Author",
    imageUrl: null,
    socialProfile: {
      username: "author",
      displayName: "Author Name",
    },
  },
  media: [
    {
      id: "post-media-1",
      position: 0,
      media: {
        id: "media-1",
        fileName: "image.jpg",
        mimeType: "image/jpeg",
        type: "IMAGE",
      },
    },
  ],
  _count: {
    reactions: 5,
    comments: 3,
  },
  reactions: [
    {
      type: "LIKE",
    },
  ],
};

describe("social feed reader", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.api.getSession.mockResolvedValue(null);
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.socialPost.findMany.mockResolvedValue([]);

    accessMock.visibleSocialPostWhere.mockReturnValue({
      personalizedVisibility: true,
    });
  });

  // --------------------------------------------------
  // Viewer identification and participation eligibility
  // --------------------------------------------------

  it("identifies a guest viewer", async () => {
    const viewer = await getSocialFeedViewer();

    expect(viewer).toEqual({
      id: "",
      name: null,
      imageUrl: null,
      username: null,
      isAuthenticated: false,
      hasActiveSocialProfile: false,
      canParticipate: false,
      participationMessage: null,
    });

    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("identifies an eligible active user with a verified email and active social profile", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    const viewer = await getSocialFeedViewer();

    expect(viewer).toEqual({
      id: "learner-123",
      name: "Learner",
      imageUrl: "/learner.jpg",
      username: "learner",
      isAuthenticated: true,
      hasActiveSocialProfile: true,
      canParticipate: true,
      participationMessage: null,
    });

    expect(prismaMock.user.findUnique).toHaveBeenCalledOnce();
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: {
        id: "learner-123",
      },
      select: {
        id: true,
        name: true,
        imageUrl: true,
        status: true,
        emailVerified: true,
        socialProfile: {
          select: {
            status: true,
            username: true,
          },
        },
      },
    });
  });

  it("allows an active user without a social profile to browse but not participate", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);

    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      socialProfile: null,
    });

    const viewer = await getSocialFeedViewer();

    expect(viewer).toEqual({
      id: "learner-123",
      name: "Learner",
      imageUrl: "/learner.jpg",
      username: null,
      isAuthenticated: true,
      hasActiveSocialProfile: false,
      canParticipate: false,
      participationMessage:
        "Create your social profile before participating.",
    });
  });

  it("allows an unverified user to browse but not participate", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);

    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      emailVerified: false,
    });

    const viewer = await getSocialFeedViewer();

    expect(viewer).toEqual({
      id: "learner-123",
      name: "Learner",
      imageUrl: "/learner.jpg",
      username: "learner",
      isAuthenticated: true,
      hasActiveSocialProfile: true,
      canParticipate: false,
      participationMessage:
        "Please verify your email address before participating.",
    });
  });

  it("does not grant personalized access to an inactive account", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);

    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      status: "Suspended",
    });

    const viewer = await getSocialFeedViewer();

    expect(viewer).toEqual({
      id: "learner-123",
      name: "Learner",
      imageUrl: "/learner.jpg",
      username: "learner",
      isAuthenticated: true,
      hasActiveSocialProfile: false,
      canParticipate: false,
      participationMessage: "Your account is not active.",
    });
  });

  it("does not allow participation when the social profile is inactive", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);

    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      socialProfile: {
        status: "SUSPENDED",
      },
    });

    const viewer = await getSocialFeedViewer();

    expect(viewer).toEqual({
      id: "learner-123",
      name: "Learner",
      imageUrl: "/learner.jpg",
      username: null,
      isAuthenticated: true,
      hasActiveSocialProfile: false,
      canParticipate: false,
      participationMessage: "Your social profile is not active.",
    });
  });

  // --------------------------------------------------
  // Feed visibility
  // --------------------------------------------------

  it("uses public-only visibility for guests", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([
      publicFeedPost,
    ]);

    const result = await getSocialFeedPosts();

    expect(prismaMock.socialPost.findMany).toHaveBeenCalledOnce();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

   expect(query.where).toEqual({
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
    });

    expect(query.take).toBe(21);
    expect(result.posts).toHaveLength(1);
    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("uses public-only visibility for a user without an active social profile", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);

    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      socialProfile: null,
    });

    await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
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
    });
    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("uses personalized visibility for an active social viewer", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    await getSocialFeedPosts();

    expect(
      accessMock.visibleSocialPostWhere,
    ).toHaveBeenCalledWith("learner-123");

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
      personalizedVisibility: true,
    });
  });

  it("uses public-only visibility for an unverified user with an active profile", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);

    prismaMock.user.findUnique.mockResolvedValue({
      ...activeUser,
      emailVerified: false,
    });

    await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where).toEqual({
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
    });

    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // Feed ordering and pagination
  // --------------------------------------------------

  it("orders posts newest first and limits the page to 20", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([]);

    await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.orderBy).toEqual([
      { publishedAt: "desc" },
      { createdAt: "desc" },
      { id: "desc" },
    ]);

    expect(query.take).toBe(21);
  });

  // --------------------------------------------------
  // Media selection
  // --------------------------------------------------

  it("filters attached social-post media and orders it by position", async () => {
    await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.select.media).toEqual({
      orderBy: {
        position: "asc",
      },
      where: {
        media: {
          is: {
            purpose: "SOCIAL_POST",
            status: "ATTACHED",
          },
        },
      },
      select: {
        id: true,
        position: true,
        media: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            type: true,
          },
        },
      },
    });
  });

  // --------------------------------------------------
  // Reactions and comments
  // --------------------------------------------------

  it("counts reactions and visible comments", async () => {
    await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.select._count).toEqual({
      select: {
        reactions: true,
        comments: {
          where: {
            status: "VISIBLE",
          },
        },
        shares: true,
      },
    });
  });

  it("returns the viewer's reaction for an active social viewer", async () => {
    authMock.api.getSession.mockResolvedValue(activeSession);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    prismaMock.socialPost.findMany.mockResolvedValue([
      publicFeedPost,
    ]);

    const result = await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.select.reactions).toEqual({
      where: {
        userId: "learner-123",
      },
      select: {
        type: true,
      },
      take: 1,
    });

    expect(result.posts[0].viewerReaction).toBe("LIKE");
  });

  it("does not request a viewer reaction for a guest", async () => {
    await getSocialFeedPosts();

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.select.reactions).toBe(false);
  });

  // --------------------------------------------------
  // Feed result mapping
  // --------------------------------------------------

  it("maps media, author details and interaction counts into the feed result", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([
      publicFeedPost,
    ]);

    const result = await getSocialFeedPosts();

    expect(result.posts[0]).toMatchObject({
      id: "post-123",
      content: "A public learning post",
      author: {
        id: "author-123",
        name: "Author",
        username: "author",
        displayName: "Author Name",
      },
      media: [
        {
          id: "media-1",
          url: "/api/storage/media/media-1",
          position: 0,
        },
      ],
      reactionCount: 5,
      commentCount: 3,
      viewerReaction: "LIKE",
    });
  });
});
