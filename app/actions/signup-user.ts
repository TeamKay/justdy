"use server";

import { z } from "zod";

import { auth } from "@/lib/auth";
import { CAPABILITIES, ensureCapabilities } from "@/lib/auth/capabilities";
import prisma from "@/lib/prisma";
import { ensureSocialProfileForUser } from "@/lib/social/ensure-profile";
import { learnerSignupSchema } from "@/lib/zodSchemas";
import { captureMarketingContactSafely } from "@/lib/marketing/contact-service";

type SignupResult =
  | {
      type: "created";
      verificationEmailSent: boolean;
    }
  | {
      type: "exists_verified";
    }
  | {
      type: "exists_unverified";
      verificationEmailSent: boolean;
    };

type SignupValues = z.infer<typeof learnerSignupSchema>;

async function sendLearnerVerificationEmail(
  email: string,
): Promise<boolean> {
  try {
    await auth.api.sendVerificationEmail({
      body: {
        email,
         callbackURL: "/learner/verification-success",
      },
    });

    console.info("LEARNER VERIFICATION EMAIL REQUESTED:", email);
    return true;
  } catch (error) {
    console.error("LEARNER VERIFICATION EMAIL REQUEST FAILED:", error);
    return false;
  }
}

export async function signupUser(
  values: SignupValues,
): Promise<SignupResult> {
  const parsed = learnerSignupSchema.safeParse(values);

  if (!parsed.success) {
    throw new Error("Invalid signup information.");
  }

  const name = parsed.data.name.trim();
  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;
  const gradeLevel = parsed.data.gradeLevel;

  if (!name || !email || !password) {
    throw new Error("Name, email, and password are required.");
  }

  // Check existing account.
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      emailVerified: true,
    },
  });

  if (existingUser) {
    if (existingUser.emailVerified) {
      return { type: "exists_verified" };
    }

    // Allow existing unverified learners to request another email.
    const verificationEmailSent =
      await sendLearnerVerificationEmail(email);

    return {
      type: "exists_unverified",
      verificationEmailSent,
    };
  }

  // Create the account. Automatic verification sending remains
  // disabled in lib/auth.ts to protect other account workflows.
  await auth.api.signUpEmail({
    body: {
      name,
      email,
      password,
    },
  });

  // Confirm the newly created user exists and is a learner.
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
    },
  });

  if (!user) {
    throw new Error(
      "Account creation succeeded, but the user could not be found.",
    );
  }

  if (user.role !== "LEARNER") {
    throw new Error(
      "Account creation produced an unexpected platform role.",
    );
  }

  // Create/update learner profile with grade.
  await prisma.studentProfile.upsert({
    where: {
      userId: user.id,
    },
    create: {
      userId: user.id,
      gradeLevel,
    },
    update: {
      gradeLevel,
    },
  });

  // Record account email as a marketing contact.
  // This does not grant marketing consent.
  await captureMarketingContactSafely(
    {
      email,
      name,
      sourceType: "USER_ACCOUNT",
      sourceRecordId: user.id,
      sourceRole: "ACCOUNT_EMAIL",
      userId: user.id,
    },
    "learner account signup",
  );

  // Create social profile.
  await ensureSocialProfileForUser(user.id);

  // Initial learner capabilities.
  await ensureCapabilities(user.id, [
    CAPABILITIES.LEARN,
    CAPABILITIES.BOOK_TUTORING,
  ]);

  // Explicitly request verification email for learner signup.
  const verificationEmailSent =
    await sendLearnerVerificationEmail(email);

  return {
    type: "created",
    verificationEmailSent,
  };
}