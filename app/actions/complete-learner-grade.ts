"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

const gradeSchema = z.enum([
  "Grade1",
  "Grade2",
  "Grade3",
  "Grade4",
  "Grade5",
  "Grade6",
  "Grade7",
  "Grade8",
  "Grade9",
  "Grade10",
  "Grade11",
  "Grade12",
]);

export async function completeLearnerGrade(input: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return {
      success: false as const,
      error: "Please sign in to complete your learner profile.",
    };
  }

  const parsed = gradeSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      error: "Please select a valid grade level.",
    };
  }

  const user = await prisma.user.findUnique({
    where: {
      id: session.user.id,
    },
    select: {
      id: true,
      role: true,
      status: true,
    },
  });

  if (!user || user.role !== "LEARNER") {
    return {
      success: false as const,
      error: "This page is only available to learner accounts.",
    };
  }

  if (user.status !== "Active") {
    return {
      success: false as const,
      error: "Your account is not currently active.",
    };
  }

  await prisma.studentProfile.upsert({
    where: {
      userId: user.id,
    },
    create: {
      userId: user.id,
      gradeLevel: parsed.data,
    },
    update: {
      gradeLevel: parsed.data,
    },
  });

  return {
    success: true as const,
  };
}