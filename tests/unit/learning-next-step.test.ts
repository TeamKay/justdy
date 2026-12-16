import { describe, expect, it } from "vitest";
import { getLearningNextStep } from "@/lib/learning/next-step";

describe("getLearningNextStep", () => {
  const olderDate = new Date("2026-12-08T10:00:00.000Z");
  const newerDate = new Date("2026-12-10T10:00:00.000Z");

  it("prioritises tutor next-step feedback", () => {
    const result = getLearningNextStep([
      {
        id: "s1",
        scheduledStart: olderDate,
        nextStep: "Practise solving linear equations.",
        needsPractice: "Review algebraic expressions.",
      },
    ]);

    expect(result.source).toBe("tutor_next_step");
    expect(result.message).toBe("Practise solving linear equations.");
  });

  it("uses the latest session containing next-step feedback", () => {
    const result = getLearningNextStep([
      {
        id: "older",
        scheduledStart: olderDate,
        nextStep: "Review fractions.",
        needsPractice: null,
      },
      {
        id: "newer",
        scheduledStart: newerDate,
        nextStep: "Practise equations.",
        needsPractice: null,
      },
    ]);

    expect(result.message).toBe("Practise equations.");
    expect(result.recordedAt).toEqual(newerDate);
  });

  it("uses tutor practice feedback when no next step exists", () => {
    const result = getLearningNextStep([
      {
        id: "s1",
        scheduledStart: newerDate,
        nextStep: null,
        needsPractice: "Practise multiplication.",
      },
    ]);

    expect(result.source).toBe("tutor_practice");
    expect(result.message).toBe("Practise multiplication.");
  });

  it("prioritises next-step feedback over newer practice feedback", () => {
    const result = getLearningNextStep([
      {
        id: "newer",
        scheduledStart: newerDate,
        nextStep: null,
        needsPractice: "Review fractions.",
      },
      {
        id: "older",
        scheduledStart: olderDate,
        nextStep: "Continue practising equations.",
        needsPractice: null,
      },
    ]);

    expect(result.source).toBe("tutor_next_step");
    expect(result.message).toBe("Continue practising equations.");
  });

  it("ignores empty and whitespace-only feedback", () => {
    const result = getLearningNextStep([
      {
        id: "s1",
        scheduledStart: newerDate,
        nextStep: "   ",
        needsPractice: "",
      },
    ]);

    expect(result.source).toBe("general");
    expect(result.recordedAt).toBeNull();
  });

  it("returns a neutral suggestion when no tutor feedback exists", () => {
    const result = getLearningNextStep([]);

    expect(result.source).toBe("general");
    expect(result.lessonTitle).toBeNull();
    expect(result.recordedAt).toBeNull();
    expect(result.message).toContain("Review your recent learning activities");
  });

  it("includes the lesson title when available", () => {
    const result = getLearningNextStep([
      {
        id: "s1",
        scheduledStart: newerDate,
        nextStep: "Practise equations.",
        needsPractice: null,
        service: { title: "Mathematics" },
      },
    ]);

    expect(result.lessonTitle).toBe("Mathematics");
  });
});