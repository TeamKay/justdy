
"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

const ALLOWED_GRADE_LEVELS = [
  "Pre-K",
  "Kindergarten",
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
  "Grade 10",
  "Grade 11",
  "Grade 12",
] as const;

export type GradeLevel = (typeof ALLOWED_GRADE_LEVELS)[number];

export async function saveLearnerGrade(gradeLevel: string) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return {
        success: false,
        error: "Please sign in to save your learning level.",
      };
    }

    if (
      !ALLOWED_GRADE_LEVELS.includes(
        gradeLevel as GradeLevel,
      )
    ) {
      return {
        success: false,
        error: "Please select a valid grade level.",
      };
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (!user || String(user.role).toUpperCase() !== "LEARNER") {
      return {
        success: false,
        error: "Only learner accounts can save a learning grade.",
      };
    }

    await prisma.studentProfile.upsert({
      where: {
        userId: session.user.id,
      },
      create: {
        userId: session.user.id,
        gradeLevel,
      },
      update: {
        gradeLevel,
      },
    });

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/learner");
    revalidatePath("/dashboard/progress");
    revalidatePath("/dashboard/sessions");

    return {
      success: true,
      gradeLevel,
      message: "Your learning level has been saved!",
    };
  } catch (error) {
    console.error("Save learner grade error:", error);

    return {
      success: false,
      error: "We couldn't save your grade. Please try again.",
    };
  }
}

export async function saveWeeklyLearningTarget(target: number) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return {
        success: false,
        error: "Please sign in to update your weekly learning target.",
      };
    }

    if (!Number.isInteger(target) || target < 1 || target > 20) {
      return {
        success: false,
        error: "Choose a weekly target between 1 and 20.",
      };
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (!user || String(user.role).toUpperCase() !== "LEARNER") {
      return {
        success: false,
        error: "Only learner accounts can update a learning target.",
      };
    }

    const profile = await prisma.studentProfile.update({
      where: { userId: session.user.id },
      data: { weeklyLearningTarget: target },
      select: { weeklyLearningTarget: true },
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/learner");
    revalidatePath("/dashboard/progress");

    return {
      success: true,
      weeklyLearningTarget: profile.weeklyLearningTarget,
      message: "Your weekly learning target has been updated.",
    };
  } catch (error) {
    console.error("Save weekly learning target error:", error);

    return {
      success: false,
      error: "We couldn't update your weekly target. Please try again.",
    };
  }
}