"use server";

import { z } from "zod";

import { auth } from "@/lib/auth";
import { CAPABILITIES, ensureCapabilities } from "@/lib/auth/capabilities";
import prisma from "@/lib/prisma";
import { ensureSocialProfileForUser } from "@/lib/social/ensure-profile";
import { learnerSignupSchema } from "@/lib/zodSchemas";
import { captureMarketingContactSafely } from "@/lib/marketing/contact-service";

type SignupResult =
  | { type: "created"; verificationEmailSent: boolean }
  | { type: "exists_verified" }
  | { type: "exists_unverified"; verificationEmailSent: boolean };

type SignupValues = z.infer<typeof learnerSignupSchema>;

async function sendLearnerVerificationEmail(email: string): Promise<boolean> {
  try {
    await auth.api.sendVerificationEmail({
      body: { email, callbackURL: "/learner/verification-success" },
    });
    console.info("LEARNER VERIFICATION EMAIL REQUESTED:", email);
    return true;
  } catch (error) {
    console.error("LEARNER VERIFICATION EMAIL REQUEST FAILED:", error);
    return false;
  }
}

export async function signupUser(values: SignupValues): Promise<SignupResult> {
  const parsed = learnerSignupSchema.safeParse(values);
  if (!parsed.success) throw new Error("Invalid signup information.");

  const name = parsed.data.name.trim();
  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;
  if (!name || !email || !password) {
    throw new Error("Name, email, and password are required.");
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });

  if (existingUser) {
    if (existingUser.emailVerified) return { type: "exists_verified" };
    return {
      type: "exists_unverified",
      verificationEmailSent: await sendLearnerVerificationEmail(email),
    };
  }

  // Signup no longer asks for grade level.
  await auth.api.signUpEmail({ body: { name, email, password } });

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true },
  });
  if (!user) {
    throw new Error("Account creation succeeded, but the user could not be found.");
  }
  if (user.role !== "LEARNER") {
    throw new Error("Account creation produced an unexpected platform role.");
  }

  // Create an empty learner profile; grade can be added later from Profile.
  await prisma.studentProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id },
    update: {},
  });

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

  await ensureSocialProfileForUser(user.id);
  await ensureCapabilities(user.id, [
    CAPABILITIES.LEARN,
    CAPABILITIES.BOOK_TUTORING,
  ]);

  return {
    type: "created",
    verificationEmailSent: await sendLearnerVerificationEmail(email),
  };
}
