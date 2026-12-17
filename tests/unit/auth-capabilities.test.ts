import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUniqueMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: findUniqueMock,
    },
  },
}));

import {
  CAPABILITIES,
  hasCapability,
  canLearn,
  canTeach,
  canTutor,
  canReceivePayouts,
} from "@/lib/auth/capabilities";

const learner = {
  role: "LEARNER",
  status: "Active",
  teachingProfile: null,
};

const pendingTutor = {
  role: "TUTOR",
  status: "Active",
  teachingProfile: {
    verificationStatus: "Pending",
  },
};

const verifiedTutor = {
  role: "TUTOR",
  status: "Active",
  teachingProfile: {
    verificationStatus: "Verified",
  },
};

const administrator = {
  role: "ADMIN",
  status: "Active",
  teachingProfile: null,
};

describe("account capabilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUniqueMock.mockResolvedValue(learner);
  });

  it("allows an active learner to learn and book tutoring", async () => {
    findUniqueMock.mockResolvedValue(learner);

    expect(await canLearn("user-1")).toBe(true);
    expect(
      await hasCapability("user-1", CAPABILITIES.BOOK_TUTORING),
    ).toBe(true);
  });

  it("allows a pending tutor to learn and book tutoring", async () => {
    findUniqueMock.mockResolvedValue(pendingTutor);

    expect(await canLearn("tutor-1")).toBe(true);
    expect(
      await hasCapability("tutor-1", CAPABILITIES.BOOK_TUTORING),
    ).toBe(true);
  });

  it("does not allow a pending tutor to teach or receive payouts", async () => {
    findUniqueMock.mockResolvedValue(pendingTutor);

    expect(await canTeach("tutor-1")).toBe(false);
    expect(await canTutor("tutor-1")).toBe(false);
    expect(await canReceivePayouts("tutor-1")).toBe(false);
  });

  it("allows a verified tutor to learn, teach, tutor and receive payouts", async () => {
    findUniqueMock.mockResolvedValue(verifiedTutor);

    expect(await canLearn("tutor-1")).toBe(true);
    expect(await canTeach("tutor-1")).toBe(true);
    expect(await canTutor("tutor-1")).toBe(true);
    expect(await canReceivePayouts("tutor-1")).toBe(true);
  });

  it("allows an administrator to learn but does not automatically grant teaching", async () => {
    findUniqueMock.mockResolvedValue(administrator);

    expect(await canLearn("admin-1")).toBe(true);
    expect(await canTeach("admin-1")).toBe(false);
    expect(await canTutor("admin-1")).toBe(false);
    expect(await canReceivePayouts("admin-1")).toBe(false);
  });

  it("denies all capabilities to an inactive account", async () => {
    findUniqueMock.mockResolvedValue({
      ...verifiedTutor,
      status: "Suspended",
    });

    expect(await canLearn("tutor-1")).toBe(false);
    expect(await canTeach("tutor-1")).toBe(false);
    expect(await canTutor("tutor-1")).toBe(false);
    expect(await canReceivePayouts("tutor-1")).toBe(false);
  });

  it("denies capabilities when the account does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    expect(await canLearn("missing-user")).toBe(false);
    expect(await canTeach("missing-user")).toBe(false);
  });

  it("denies teaching when a teaching profile is missing", async () => {
    findUniqueMock.mockResolvedValue({
      role: "TUTOR",
      status: "Active",
      teachingProfile: null,
    });

    expect(await canTeach("tutor-1")).toBe(false);
    expect(await canTutor("tutor-1")).toBe(false);
  });
});
