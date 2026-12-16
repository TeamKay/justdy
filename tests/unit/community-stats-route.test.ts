import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: {
      count: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

import { GET } from "@/app/api/community/stats/route";

describe("Community statistics API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.user.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4);
  });

  it("returns community statistics using public-profile and verified-tutor filters", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      members: 12,
      online: 3,
      tutors: 4,
    });

    expect(prismaMock.user.count).toHaveBeenCalledTimes(3);

    expect(prismaMock.user.count).toHaveBeenNthCalledWith(1, {
      where: {
        status: "Active",
        socialProfile: {
          is: {
            status: "ACTIVE",
          },
        },
      },
    });

    expect(prismaMock.user.count).toHaveBeenNthCalledWith(
      2,
      {
        where: {
          status: "Active",
          lastSeenAt: {
            gte: expect.any(Date),
          },
          socialProfile: {
            is: {
              status: "ACTIVE",
            },
          },
        },
      },
    );

    expect(prismaMock.user.count).toHaveBeenNthCalledWith(3, {
      where: {
        status: "Active",
        role: "TUTOR",
        teachingProfile: {
          is: {
            verificationStatus: "Verified",
          },
        },
      },
    });
  });

  it("returns a server error when statistics cannot be loaded", async () => {
    prismaMock.user.count.mockReset();
    prismaMock.user.count.mockRejectedValue(
      new Error("Database unavailable"),
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: "Unable to load community statistics.",
    });
  });
});
