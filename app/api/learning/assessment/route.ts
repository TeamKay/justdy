
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-authenticated-user";
import prisma from "@/lib/prisma";
import { grade8LinearEquationsLesson } from "@/lib/learning/grade-8/mathematics/linear-equations";
import {
  getLinearEquationsQuestionSet,
} from "@/lib/learning/grade-8/mathematics/linear-equations-assessment-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ASSESSMENT_KEY = "grade-8-linear-equations";

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();

    if (!user) {
      return NextResponse.json(
        { error: "You must be signed in to submit an assessment." },
        { status: 401 },
      );
    }

    const studentProfile = await prisma.studentProfile.findUnique({
      where: { userId: user.id },
      select: { gradeLevel: true },
    });

    if (!studentProfile) {
      return NextResponse.json(
        { error: "A learner profile is required to save this assessment." },
        { status: 403 },
      );
    }

    if (!studentProfile.gradeLevel) {
      return NextResponse.json(
        { error: "Complete your learner grade information first." },
        { status: 409 },
      );
    }

    const body: unknown = await request.json().catch(() => null);

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid assessment submission." },
        { status: 400 },
      );
    }

    if (body.assessmentKey !== ASSESSMENT_KEY) {
      return NextResponse.json(
        { error: "Unsupported assessment." },
        { status: 400 },
      );
    }

    if (!isRecord(body.answers)) {
      return NextResponse.json(
        { error: "Assessment answers are required." },
        { status: 400 },
      );
    }

    const questionSet = getLinearEquationsQuestionSet({
      version: body.version,
      mode: body.mode,
      questionIds: body.questionIds,
    });

    if (!questionSet.success) {
      return NextResponse.json(
        { error: questionSet.error },
        { status: 400 },
      );
    }

    if (questionSet.mode === "targeted-practice") {
      const skillKeys = new Set(
        questionSet.questions.map((question) => question.skillKey),
      );

      if (skillKeys.size !== 1) {
        return NextResponse.json(
          {
            error:
              "Targeted practice questions must belong to one skill.",
          },
          { status: 400 },
        );
      }
    }

    const questions = questionSet.questions;
    const submittedAnswers = body.answers;
    const questionIds = questions.map((question) => question.id);
    const submittedIds = Object.keys(submittedAnswers);

    // Require exactly one answer for every question in this approved set.
    if (
      submittedIds.length !== questionIds.length ||
      questionIds.some((id) => !Object.hasOwn(submittedAnswers, id)) ||
      submittedIds.some((id) => !questionIds.includes(id))
    ) {
      return NextResponse.json(
        { error: "Please answer every assessment question." },
        { status: 400 },
      );
    }

    if (questionSet.mode === "targeted-practice") {
  const skillKeys = new Set(
    questionSet.questions.map((question) => question.skillKey),
  );

  if (skillKeys.size !== 1) {
    return NextResponse.json(
      {
        error:
          "Targeted practice questions must belong to one skill.",
      },
      { status: 400 },
    );
  }
}

    // Validate and normalise every selected option.
    // Only validated answer indexes are persisted.
    const validatedAnswers: Record<string, number> = {};

    for (const question of questions) {
      const answer = submittedAnswers[question.id];

      if (
        typeof answer !== "number" ||
        !Number.isInteger(answer) ||
        answer < 0 ||
        answer >= question.options.length
      ) {
        return NextResponse.json(
          { error: "One or more submitted answers are invalid." },
          { status: 400 },
        );
      }

      validatedAnswers[question.id] = answer;
    }

    // The server calculates the score using the official answer key.
    const score = questions.reduce((total, question) => {
      return total + (
        validatedAnswers[question.id] === question.correctAnswer
          ? question.points
          : 0
      );
    }, 0);

    const maxScore = questions.reduce(
      (total, question) => total + question.points,
      0,
    );

    const percentage =
      maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

    const completedAt = new Date();

    const activity = await prisma.learningActivity.create({
      data: {
        userId: user.id,
        activityType: "ASSESSMENT",
        status: "COMPLETED",
        score,
        maxScore,
        answers: validatedAnswers,
        startedAt: completedAt,
        completedAt,
        metadata: {
          assessmentKey: ASSESSMENT_KEY,
          gradeLevel: studentProfile.gradeLevel,
          subject: grade8LinearEquationsLesson.subject,
          topic: grade8LinearEquationsLesson.topic,
          percentage,
          assessmentVersion: questionSet.assessment.version,
          assessmentMode: questionSet.mode,
          skillDefinitionVersion:
            questionSet.assessment.skillDefinitionVersion,
          questionIds,
          questionCount: questions.length,
        },
      },
      select: {
        id: true,
        score: true,
        maxScore: true,
        completedAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        assessment: {
          assessmentKey: ASSESSMENT_KEY,
          version: questionSet.assessment.version,
          mode: questionSet.mode,
          questionCount: questions.length,
        },
        activity: {
          ...activity,
          percentage,
          completedAt: activity.completedAt?.toISOString() ?? null,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/learning/assessment error:", error);

    return NextResponse.json(
      { error: "Unable to save your assessment. Please try again." },
      { status: 500 },
    );
  }
}
