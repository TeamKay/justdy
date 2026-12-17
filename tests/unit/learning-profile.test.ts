
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  headers: vi.fn(),
  revalidatePath: vi.fn(),
  userFindUnique: vi.fn(),
  hasCapability: vi.fn(),
  studentProfileUpdate: vi.fn(),
  studentProfileUpsert: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: mocks.headers,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock("@/lib/auth/capabilities", () => ({
  CAPABILITIES: {
    LEARN: "CAN_LEARN",
  },
  hasCapability: mocks.hasCapability,
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: mocks.userFindUnique,
    },
    studentProfile: {
      update: mocks.studentProfileUpdate,
      upsert: mocks.studentProfileUpsert,
    },
  },
}));

import { saveWeeklyLearningTarget } from "@/app/actions/learning-profile";

describe("saveWeeklyLearningTarget", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.headers.mockResolvedValue(new Headers());
    mocks.hasCapability.mockResolvedValue(true);
    mocks.getSession.mockResolvedValue({
      user: {
        id: "learner-1",
      },
    });

    mocks.userFindUnique.mockResolvedValue({
      role: "LEARNER",
    });

    mocks.studentProfileUpdate.mockImplementation(
      async ({ data }) => ({
        weeklyLearningTarget: data.weeklyLearningTarget,
      }),
    );
  });

  it("rejects unauthenticated users", async () => {
    mocks.getSession.mockResolvedValue(null);

    const result = await saveWeeklyLearningTarget(5);

    expect(result.success).toBe(false);
    expect(result.error).toContain("sign in");
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
    expect(mocks.studentProfileUpdate).not.toHaveBeenCalled();
  });

  it("rejects users who do not have learning access", async () => {
  mocks.hasCapability.mockResolvedValue(false);

  const result = await saveWeeklyLearningTarget(5);

  expect(result.success).toBe(false);
  expect(result.error).toContain("eligible for learning access");
  expect(mocks.studentProfileUpdate).not.toHaveBeenCalled();
});

  it("rejects users whose account is missing or inactive", async () => {
  mocks.hasCapability.mockResolvedValue(false);

  const result = await saveWeeklyLearningTarget(5);

  expect(result.success).toBe(false);
  expect(mocks.studentProfileUpdate).not.toHaveBeenCalled();
});

  it.each([0, -1, 21, 1.5, NaN, Infinity])(
    "rejects invalid weekly target %s",
    async (target) => {
      const result = await saveWeeklyLearningTarget(target);

      expect(result.success).toBe(false);
      expect(result.error).toContain("between 1 and 20");
      expect(mocks.userFindUnique).not.toHaveBeenCalled();
      expect(mocks.studentProfileUpdate).not.toHaveBeenCalled();
    },
  );

  it("saves a valid weekly target for an authenticated learner", async () => {
    const result = await saveWeeklyLearningTarget(7);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.weeklyLearningTarget).toBe(7);
      expect(result.message).toContain("updated");
    }

  expect(mocks.hasCapability).toHaveBeenCalledWith(
  "learner-1",
  "CAN_LEARN",
);

    expect(mocks.studentProfileUpdate).toHaveBeenCalledWith({
      where: { userId: "learner-1" },
      data: { weeklyLearningTarget: 7 },
      select: { weeklyLearningTarget: true },
    });
  });

  it("allows the minimum target of one", async () => {
    const result = await saveWeeklyLearningTarget(1);

    expect(result.success).toBe(true);
    expect(mocks.studentProfileUpdate).toHaveBeenCalled();
  });

  it("allows the maximum target of twenty", async () => {
    const result = await saveWeeklyLearningTarget(20);

    expect(result.success).toBe(true);
    expect(mocks.studentProfileUpdate).toHaveBeenCalled();
  });

  it("revalidates the relevant dashboard pages after saving", async () => {
    await saveWeeklyLearningTarget(5);

    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/dashboard/learner",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/dashboard/progress",
    );
  });

  it("returns a safe error when the database update fails", async () => {
    mocks.studentProfileUpdate.mockRejectedValue(
      new Error("Database unavailable"),
    );

    const consoleSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      const result = await saveWeeklyLearningTarget(5);

      expect(result.success).toBe(false);
      expect(result.error).toContain("couldn't update");
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
