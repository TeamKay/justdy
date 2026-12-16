
import { describe, expect, it } from "vitest";

import {
  calculateCurrentStreak,
  getLearningDateKeys,
  getUtcDateKey,
} from "@/lib/learning/streaks";

describe("getUtcDateKey", () => {
  it("uses UTC rather than the machine's local timezone", () => {
    expect(
      getUtcDateKey(new Date("2026-12-10T00:30:00.000Z")),
    ).toBe("2026-12-10");
  });
});

describe("calculateCurrentStreak", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");

  it("counts consecutive learning days including today", () => {
    expect(
      calculateCurrentStreak(
        ["2026-12-10", "2026-12-09", "2026-12-08"],
        now,
      ),
    ).toBe(3);
  });

  it("preserves a streak when the learner was last active yesterday", () => {
    expect(
      calculateCurrentStreak(
        ["2026-12-09", "2026-12-08"],
        now,
      ),
    ).toBe(2);
  });

  it("returns zero when the learner missed today and yesterday", () => {
    expect(
      calculateCurrentStreak(["2026-12-08"], now),
    ).toBe(0);
  });

  it("does not count duplicate activity dates more than once", () => {
    expect(
      calculateCurrentStreak(
        [
          "2026-12-10",
          "2026-12-10",
          "2026-12-09",
          "2026-12-09",
        ],
        now,
      ),
    ).toBe(2);
  });

  it("handles month and year boundaries", () => {
    expect(
      calculateCurrentStreak(
        ["2027-01-01", "2026-12-31", "2026-12-30"],
        new Date("2027-01-01T10:00:00.000Z"),
      ),
    ).toBe(3);
  });
});

describe("getLearningDateKeys", () => {
  it("includes completed activities, completed sessions, and challenge attempts", () => {
    const dates = getLearningDateKeys({
      activities: [
        {
          status: "COMPLETED",
          completedAt: new Date("2026-12-10T09:00:00.000Z"),
          createdAt: new Date("2026-12-09T09:00:00.000Z"),
        },
      ],
      sessions: [
        {
          endedAt: new Date("2026-12-09T16:00:00.000Z"),
          scheduledEnd: new Date("2026-12-09T15:00:00.000Z"),
        },
      ],
      challengeAttempts: [
        {
          submittedAt: new Date("2026-12-08T11:00:00.000Z"),
        },
      ],
    });

    expect([...dates].sort()).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
    ]);
  });

  it("excludes unfinished activities", () => {
    const dates = getLearningDateKeys({
      activities: [
        {
          status: "STARTED",
          completedAt: null,
          createdAt: new Date("2026-12-10T09:00:00.000Z"),
        },
      ],
      sessions: [],
      challengeAttempts: [],
    });

    expect(dates.size).toBe(0);
  });

  it("uses createdAt when a completed activity has no completedAt", () => {
    const dates = getLearningDateKeys({
      activities: [
        {
          status: "COMPLETED",
          completedAt: null,
          createdAt: new Date("2026-12-10T09:00:00.000Z"),
        },
      ],
      sessions: [],
      challengeAttempts: [],
    });

    expect(dates.has("2026-12-10")).toBe(true);
  });

  it("uses scheduledEnd for a completed session without endedAt", () => {
    const dates = getLearningDateKeys({
      activities: [],
      sessions: [
        {
          endedAt: null,
          scheduledEnd: new Date("2026-12-10T15:00:00.000Z"),
        },
      ],
      challengeAttempts: [],
    });

    expect(dates.has("2026-12-10")).toBe(true);
  });

  it("counts an incorrect daily challenge submission as participation", () => {
    const dates = getLearningDateKeys({
      activities: [],
      sessions: [],
      challengeAttempts: [
        {
          submittedAt: new Date("2026-12-10T12:00:00.000Z"),
        },
      ],
    });

    expect(dates.has("2026-12-10")).toBe(true);
  });
});
