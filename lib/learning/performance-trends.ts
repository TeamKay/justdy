export type AssessmentPerformanceRecord = {
  id: string;
  activityType: string;
  status: string;
  score: number | null;
  maxScore: number | null;
  createdAt: Date;
  completedAt: Date | null;
  metadata: unknown;
};

export type AssessmentTrend = {
  assessmentKey: string;
  assessmentVersion: number;
  gradeLevel: string;
  subject: string | null;
  topic: string | null;
  attempts: number;
  previousScore: number | null;
  latestScore: number | null;
  change: number | null;
  direction: "improving" | "declining" | "stable" | "insufficient";
  latestCompletedAt: Date | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getValidAssessmentMetadata(metadata: unknown) {
  if (!isRecord(metadata)) return null;

  const assessmentKey = metadata.assessmentKey;
  const assessmentVersion = metadata.assessmentVersion;
  const gradeLevel = metadata.gradeLevel;

  if (
    typeof assessmentKey !== "string" ||
    !assessmentKey.trim() ||
    typeof assessmentVersion !== "number" ||
    !Number.isInteger(assessmentVersion) ||
    assessmentVersion < 1 ||
    typeof gradeLevel !== "string" ||
    !gradeLevel.trim()
  ) {
    return null;
  }

  return {
    assessmentKey,
    assessmentVersion,
    gradeLevel,
    subject:
      typeof metadata.subject === "string" ? metadata.subject : null,
    topic: typeof metadata.topic === "string" ? metadata.topic : null,
  };
}

export function calculateAssessmentPerformanceTrends(
  records: AssessmentPerformanceRecord[],
): AssessmentTrend[] {
  const groups = new Map<
    string,
    {
      assessmentKey: string;
      assessmentVersion: number;
      gradeLevel: string;
      subject: string | null;
      topic: string | null;
      attempts: {
        score: number;
        completedAt: Date;
      }[];
    }
  >();

  for (const record of records) {
    if (
      record.activityType.trim().toUpperCase() !== "ASSESSMENT" ||
      record.status.trim().toUpperCase() !== "COMPLETED" ||
      record.score === null ||
      record.maxScore === null ||
      !Number.isFinite(record.score) ||
      !Number.isFinite(record.maxScore) ||
      record.maxScore <= 0 ||
      record.score < 0 ||
      record.score > record.maxScore
    ) {
      continue;
    }

    const metadata = getValidAssessmentMetadata(record.metadata);

    if (!metadata) continue;

    const completedAt = record.completedAt ?? record.createdAt;

    if (
      !(completedAt instanceof Date) ||
      !Number.isFinite(completedAt.getTime())
    ) {
      continue;
    }

    const key = JSON.stringify([
      metadata.assessmentKey,
      metadata.assessmentVersion,
      metadata.gradeLevel,
    ]);

    let group = groups.get(key);

    if (!group) {
      group = {
        ...metadata,
        attempts: [],
      };

      groups.set(key, group);
    }

    group.attempts.push({
      score: (record.score / record.maxScore) * 100,
      completedAt,
    });
  }

  return [...groups.values()]
    .map((group) => {
      const attempts = [...group.attempts].sort(
        (a, b) => a.completedAt.getTime() - b.completedAt.getTime(),
      );

      const latest = attempts.at(-1);
      const previous = attempts.at(-2);

      const latestScore =
        latest ? Math.round(latest.score * 10) / 10 : null;

      const previousScore =
        previous ? Math.round(previous.score * 10) / 10 : null;

      const change =
        latestScore !== null && previousScore !== null
          ? Math.round((latestScore - previousScore) * 10) / 10
          : null;

      return {
        assessmentKey: group.assessmentKey,
        assessmentVersion: group.assessmentVersion,
        gradeLevel: group.gradeLevel,
        subject: group.subject,
        topic: group.topic,
        attempts: attempts.length,
        previousScore,
        latestScore,
        change,
        direction:
          change === null
            ? "insufficient" as const
            : change > 0
              ? "improving" as const
              : change < 0
                ? "declining" as const
                : "stable" as const,
        latestCompletedAt: latest?.completedAt ?? null,
      };
    })
    .sort(
      (a, b) =>
        (b.latestCompletedAt?.getTime() ?? 0) -
        (a.latestCompletedAt?.getTime() ?? 0),
    );
}