
import { describe, expect, it } from "vitest";
import {
  calculateWeeklyLearningProgress,
  DEFAULT_WEEKLY_LEARNING_TARGET,
} from "@/lib/learning/weekly-goals";

describe("calculateWeeklyLearningProgress", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");

  it("counts completed activities, sessions, and challenge attempts", () => {
    const result = calculateWeeklyLearningProgress({
      activities: [
        {
          id: "a1",
          status: "COMPLETED",
          createdAt: now,
          completedAt: now,
        },
        {
          id: "a2",
          status: "STARTED",
          createdAt: now,
          completedAt: null,
        },
      ],
      sessions: [
        {
          id: "s1",
          scheduledEnd: now,
          endedAt: now,
        },
      ],
      challengeAttempts: [
        { id: "c1", submittedAt: now },
      ],
      target: 5,
      now,
    });

    expect(result.completed).toBe(3);
    expect(result.remaining).toBe(2);
    expect(result.percentage).toBe(60);
  });

  it("counts incorrect challenge attempts as participation", () => {
    const result = calculateWeeklyLearningProgress({
      activities: [],
      sessions: [],
      challengeAttempts: [
        { id: "c1", submittedAt: now },
      ],
      target: 5,
      now,
    });

    expect(result.completed).toBe(1);
  });

  it("excludes activities outside the current week", () => {
    const result = calculateWeeklyLearningProgress({
      activities: [
        {
          id: "old",
          status: "COMPLETED",
          createdAt: new Date("2026-12-06T12:00:00.000Z"),
          completedAt: new Date("2026-12-06T12:00:00.000Z"),
        },
        {
          id: "current",
          status: "COMPLETED",
          createdAt: now,
          completedAt: now,
        },
      ],
      sessions: [],
      challengeAttempts: [],
      target: 5,
      now,
    });

    expect(result.completed).toBe(1);
  });

  it("uses completedAt instead of createdAt when available", () => {
    const result = calculateWeeklyLearningProgress({
      activities: [
        {
          id: "a1",
          status: "COMPLETED",
          createdAt: new Date("2026-12-06T12:00:00.000Z"),
          completedAt: now,
        },
      ],
      sessions: [],
      challengeAttempts: [],
      target: 5,
      now,
    });

    expect(result.completed).toBe(1);
  });

  it("does not exceed 100 percent", () => {
    const result = calculateWeeklyLearningProgress({
      activities: Array.from({ length: 8 }, (_, index) => ({
        id: `a${index}`,
        status: "COMPLETED",
        createdAt: now,
        completedAt: now,
      })),
      sessions: [],
      challengeAttempts: [],
      target: 5,
      now,
    });

    expect(result.percentage).toBe(100);
    expect(result.remaining).toBe(0);
  });

  it("falls back to the default target when the target is invalid", () => {
    const result = calculateWeeklyLearningProgress({
      activities: [],
      sessions: [],
      challengeAttempts: [],
      target: 100,
      now,
    });

    expect(result.target).toBe(DEFAULT_WEEKLY_LEARNING_TARGET);
  });

  it("calculates Monday as the beginning of the week", () => {
    const result = calculateWeeklyLearningProgress({
      activities: [],
      sessions: [],
      challengeAttempts: [],
      target: 5,
      now,
    });

    expect(result.weekStartsAt.toISOString()).toBe(
      "2026-12-07T00:00:00.000Z",
    );

    expect(result.weekEndsAt.toISOString()).toBe(
      "2026-12-14T00:00:00.000Z",
    );
  });
});
