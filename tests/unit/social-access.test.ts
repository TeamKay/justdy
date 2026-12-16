
import { describe, expect, it } from "vitest";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";

type Rule = {
  [key: string]: unknown;
};

describe("social post visibility rules", () => {
  const viewerId = "viewer-123";

  const getRules = () => {
    const where = visibleSocialPostWhere(viewerId) as unknown as {
      status?: string;
      author?: { is?: Record<string, unknown> };
      OR?: Rule[];
    };

    return { where, rules: where.OR ?? [] };
  };

  it("only includes published posts", () => {
    const { where } = getRules();

    expect(where.status).toBe("PUBLISHED");
  });

  it("requires an active author and active social profile", () => {
    const { where } = getRules();

    expect(where.author).toMatchObject({
      is: {
        status: "Active",
        socialProfile: {
          is: {
            status: "ACTIVE",
          },
        },
        socialBlocksInitiated: {
          none: {
            blockedId: viewerId,
          },
        },
        socialBlocksReceived: {
          none: {
            blockerId: viewerId,
          },
        },
      },
    });
  });

  it("includes the author's own posts", () => {
    const { rules } = getRules();

    expect(rules).toContainEqual({
      authorId: viewerId,
    });
  });


it("allows PUBLIC posts from private and public profiles", () => {
  const { rules } = getRules();

  expect(rules).toContainEqual({
    visibility: "PUBLIC",
  });

  const serializedRules = JSON.stringify(rules);

  expect(serializedRules).not.toContain('"isPrivate":true');
  expect(serializedRules).not.toContain('"isPrivate":false');
});

it("requires an accepted follow for FOLLOWERS posts", () => {
  const { rules } = getRules();

  expect(rules).toContainEqual({
    AND: [
      {
        visibility: "FOLLOWERS",
      },
      {
        author: {
          is: {
            socialFollowsReceived: {
              some: {
                followerId: viewerId,
                status: "ACCEPTED",
              },
            },
          },
        },
      },
    ],
  });
});

it("allows public posts from private profiles in the guest predicate", () => {
  expect(publicSocialPostWhere).toMatchObject({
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

  expect(JSON.stringify(publicSocialPostWhere)).not.toContain(
    '"isPrivate"',
  );
});


it("requires an accepted follow for FOLLOWERS posts regardless of profile privacy", () => {
  const { rules } = getRules();

  expect(rules).toContainEqual({
    AND: [
      {
        visibility: "FOLLOWERS",
      },
      {
        author: {
          is: {
            socialFollowsReceived: {
              some: {
                followerId: viewerId,
                status: "ACCEPTED",
              },
            },
          },
        },
      },
    ],
  });

  const serializedRules = JSON.stringify(rules);

  expect(serializedRules).not.toContain('"isPrivate":true');
  expect(serializedRules).not.toContain('"isPrivate":false');
});


  it("does not grant access through pending or rejected follow requests", () => {
    const { rules } = getRules();

    const serializedRules = JSON.stringify(rules);

    expect(serializedRules).toContain('"status":"ACCEPTED"');
    expect(serializedRules).not.toContain('"status":"PENDING"');
    expect(serializedRules).not.toContain('"status":"REJECTED"');
  });

  it("excludes authors blocked by the viewer", () => {
    const { where } = getRules();

    expect(where.author).toMatchObject({
      is: {
        socialBlocksInitiated: {
          none: {
            blockedId: viewerId,
          },
        },
      },
    });
  });

  it("excludes authors who have blocked the viewer", () => {
    const { where } = getRules();

    expect(where.author).toMatchObject({
      is: {
        socialBlocksReceived: {
          none: {
            blockerId: viewerId,
          },
        },
      },
    });
  });

  it("does not grant unrestricted ONLY_ME visibility", () => {
    const { rules } = getRules();

    const serializedRules = JSON.stringify(rules);

    expect(serializedRules).not.toContain('"visibility":"ONLY_ME"');
  });
});

describe("public social post visibility rules", () => {
  it("only includes published public posts", () => {
    expect(publicSocialPostWhere).toMatchObject({
      status: "PUBLISHED",
      visibility: "PUBLIC",
    });
  });

  it("requires an active author", () => {
    expect(publicSocialPostWhere).toMatchObject({
      author: {
        is: {
          status: "Active",
        },
      },
    });
  });

  it("requires an active social profile", () => {
    expect(publicSocialPostWhere).toMatchObject({
      author: {
        is: {
          socialProfile: {
            is: {
              status: "ACTIVE",
            },
          },
        },
      },
    });
  });

});
