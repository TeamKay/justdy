import { describe, expect, it } from "vitest";
import { calculateAssessmentPerformanceTrends } from "@/lib/learning/performance-trends";

describe("calculateAssessmentPerformanceTrends", () => {
  const firstDate = new Date("2026-12-08T10:00:00.000Z");
  const secondDate = new Date("2026-12-10T10:00:00.000Z");

  function record({
    id,
    score,
    date,
    version = 1,
    grade = "Grade 8",
    key = "grade-8-linear-equations",
  }: {
    id: string;
    score: number;
    date: Date;
    version?: number;
    grade?: string;
    key?: string;
  }) {
    return {
      id,
      activityType: "ASSESSMENT",
      status: "COMPLETED",
      score,
      maxScore: 10,
      createdAt: date,
      completedAt: date,
      metadata: {
        assessmentKey: key,
        assessmentVersion: version,
        gradeLevel: grade,
        subject: "Mathematics",
        topic: "Linear Equations",
      },
    };
  }

  it("identifies improving performance", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 5, date: firstDate }),
      record({ id: "a2", score: 8, date: secondDate }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].direction).toBe("improving");
    expect(result[0].change).toBe(30);
    expect(result[0].attempts).toBe(2);
  });

  it("identifies declining performance", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 9, date: firstDate }),
      record({ id: "a2", score: 6, date: secondDate }),
    ]);

    expect(result[0].direction).toBe("declining");
    expect(result[0].change).toBe(-30);
  });

  it("identifies stable performance", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 7, date: firstDate }),
      record({ id: "a2", score: 7, date: secondDate }),
    ]);

    expect(result[0].direction).toBe("stable");
    expect(result[0].change).toBe(0);
  });

  it("does not claim a trend with only one attempt", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 7, date: firstDate }),
    ]);

    expect(result[0].direction).toBe("insufficient");
    expect(result[0].attempts).toBe(1);
    expect(result[0].change).toBeNull();
  });

  it("does not compare different assessment versions", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 5, date: firstDate, version: 1 }),
      record({ id: "a2", score: 9, date: secondDate, version: 2 }),
    ]);

    expect(result).toHaveLength(2);
    expect(result.every((item) => item.attempts === 1)).toBe(true);
    expect(result.every((item) => item.direction === "insufficient")).toBe(
      true,
    );
  });

  it("does not compare different grade levels", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 5, date: firstDate }),
      record({ id: "a2", score: 9, date: secondDate, grade: "Grade 9" }),
    ]);

    expect(result).toHaveLength(2);
  });

  it("ignores incomplete and unrelated activities", () => {
    const result = calculateAssessmentPerformanceTrends([
      record({ id: "a1", score: 5, date: firstDate }),
      {
        ...record({ id: "a2", score: 10, date: secondDate }),
        activityType: "RESOURCE_USE",
      },
      {
        ...record({ id: "a3", score: 10, date: secondDate }),
        status: "STARTED",
      },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].attempts).toBe(1);
  });

  it("ignores invalid or missing assessment metadata", () => {
    const result = calculateAssessmentPerformanceTrends([
      {
        ...record({ id: "a1", score: 5, date: firstDate }),
        metadata: null,
      },
    ]);

    expect(result).toHaveLength(0);
  });

  it("normalises scores when maximum scores differ", () => {
    const result = calculateAssessmentPerformanceTrends([
      {
        ...record({ id: "a1", score: 5, date: firstDate }),
        maxScore: 10,
      },
      {
        ...record({ id: "a2", score: 15, date: secondDate }),
        maxScore: 20,
      },
    ]);

    expect(result[0].previousScore).toBe(50);
    expect(result[0].latestScore).toBe(75);
    expect(result[0].change).toBe(25);
  });
});