
import { describe, expect, it } from "vitest";

import {
  buildEligibleLearningAchievements,
} from "@/lib/learning/achievements";

function activity(
  date: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    status: "COMPLETED",
    createdAt: new Date(date),
    completedAt: new Date(date),
    score: null,
    maxScore: null,
    ...overrides,
  };
}

function session(date: string) {
  return {
    endedAt: new Date(date),
    scheduledEnd: new Date(date),
  };
}

function challenge(date: string) {
  return {
    submittedAt: new Date(date),
  };
}

describe("Learning achievements", () => {
  it("awards the first learning activity achievement", () => {
    const results = buildEligibleLearningAchievements({
      activities: [activity("2026-12-01T10:00:00Z")],
      sessions: [],
      challengeAttempts: [],
    });

    expect(
      results.find((item) => item.achievementKey === "FIRST_STEPS")
        ?.earnedAt,
    ).toEqual(new Date("2026-12-01T10:00:00Z"));
  });

  it("awards the five-activity achievement at the fifth completion", () => {
    const activities = Array.from({ length: 5 }, (_, index) =>
      activity(`2026-12-0${index + 1}T10:00:00Z`),
    );

    const results = buildEligibleLearningAchievements({
      activities,
      sessions: [],
      challengeAttempts: [],
    });

    expect(
      results.find(
        (item) => item.achievementKey === "LEARNING_EXPLORER",
      )?.earnedAt,
    ).toEqual(new Date("2026-12-05T10:00:00Z"));
  });


  it("uses the earliest completion date even when records are unordered", () => {
    const results = buildEligibleLearningAchievements({
      activities: [
        activity("2026-12-05T10:00:00Z"),
        activity("2026-12-01T10:00:00Z"),
        activity("2026-12-03T10:00:00Z"),
        activity("2026-12-02T10:00:00Z"),
        activity("2026-12-04T10:00:00Z"),
      ],
      sessions: [],
      challengeAttempts: [],
    });

    expect(
      results.find((item) => item.achievementKey === "FIRST_STEPS")
        ?.earnedAt,
    ).toEqual(new Date("2026-12-01T10:00:00Z"));

    expect(
      results.find((item) => item.achievementKey === "LEARNING_EXPLORER")
        ?.earnedAt,
    ).toEqual(new Date("2026-12-05T10:00:00Z"));
  });

  it("recognizes a thirty-day historical streak", () => {
    const start = new Date("2025-01-01T10:00:00Z");

    const challengeAttempts = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + index);

      return { submittedAt: date };
    });

    const results = buildEligibleLearningAchievements({
      activities: [],
      sessions: [],
      challengeAttempts,
    });

    expect(
      results.find((item) => item.achievementKey === "STREAK_30")
        ?.earnedAt,
    ).toEqual(new Date("2025-01-30T00:00:00.000Z"));
  });

  it("recognizes milestones from records older than the dashboard display window", () => {
    const activities = Array.from({ length: 5 }, (_, index) =>
      activity(`2024-01-0${index + 1}T10:00:00Z`),
    );

    const results = buildEligibleLearningAchievements({
      activities,
      sessions: [],
      challengeAttempts: [],
    });

    expect(
      results.find((item) => item.achievementKey === "FIRST_STEPS")
        ?.earnedAt,
    ).toEqual(new Date("2024-01-01T10:00:00Z"));

    expect(
      results.find((item) => item.achievementKey === "LEARNING_EXPLORER")
        ?.earnedAt,
    ).toEqual(new Date("2024-01-05T10:00:00Z"));
  });


  it("does not count unfinished activities", () => {
    const results = buildEligibleLearningAchievements({
      activities: [
        activity("2026-12-01T10:00:00Z", {
          status: "STARTED",
        }),
      ],
      sessions: [],
      challengeAttempts: [],
    });

    expect(results).toHaveLength(0);
  });

  it("awards the first lesson achievement", () => {
    const results = buildEligibleLearningAchievements({
      activities: [],
      sessions: [session("2026-12-02T10:00:00Z")],
      challengeAttempts: [],
    });

    expect(
      results.some((item) => item.achievementKey === "FIRST_LESSON"),
    ).toBe(true);
  });

  it("awards the first assessment achievement for a valid score", () => {
    const results = buildEligibleLearningAchievements({
      activities: [
        activity("2026-12-03T10:00:00Z", {
          score: 8,
          maxScore: 10,
        }),
      ],
      sessions: [],
      challengeAttempts: [],
    });

    expect(
      results.some((item) => item.achievementKey === "KNOWLEDGE_CHECK"),
    ).toBe(true);
  });

  it("does not award an assessment achievement for an invalid maximum score", () => {
    const results = buildEligibleLearningAchievements({
      activities: [
        activity("2026-12-03T10:00:00Z", {
          score: 8,
          maxScore: 0,
        }),
      ],
      sessions: [],
      challengeAttempts: [],
    });

    expect(
      results.some((item) => item.achievementKey === "KNOWLEDGE_CHECK"),
    ).toBe(false);
  });

  it("recognizes a three-day streak across different activity types", () => {
    const results = buildEligibleLearningAchievements({
      activities: [
        activity("2026-12-01T10:00:00Z"),
      ],
      sessions: [
        session("2026-12-02T10:00:00Z"),
      ],
      challengeAttempts: [
        challenge("2026-12-03T10:00:00Z"),
      ],
    });

    expect(
      results.some((item) => item.achievementKey === "STREAK_3"),
    ).toBe(true);
  });

  it("recognizes a historical seven-day streak", () => {
    const results = buildEligibleLearningAchievements({
      activities: [],
      sessions: [],
      challengeAttempts: Array.from({ length: 7 }, (_, index) =>
        challenge(`2026-12-${String(index + 1).padStart(2, "0")}T10:00:00Z`),
      ),
    });

    expect(
      results.some((item) => item.achievementKey === "STREAK_7"),
    ).toBe(true);
  });

  it("does not recognize a streak with a missing day", () => {
    const results = buildEligibleLearningAchievements({
      activities: [],
      sessions: [],
      challengeAttempts: [
        challenge("2026-12-01T10:00:00Z"),
        challenge("2026-12-02T10:00:00Z"),
        challenge("2026-12-04T10:00:00Z"),
      ],
    });

    expect(
      results.some((item) => item.achievementKey === "STREAK_3"),
    ).toBe(false);
  });
});
