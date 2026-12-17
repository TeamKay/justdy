"use server";

import { z } from "zod";
import { auth } from "@/lib/auth";

const resendVerificationSchema = z.object({
  email: z.string().trim().email().max(254),
});

export async function resendVerificationEmail(input: unknown) {
  const parsed = resendVerificationSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      message: "Enter a valid email address.",
    };
  }

  const email = parsed.data.email.toLowerCase();

  try {
    await auth.api.sendVerificationEmail({
      body: {
        email,
         callbackURL: "/learner/verification-success",
      },
    });

    return {
      success: true as const,
      message:
        "If this account needs verification, a verification email has been requested. Check your inbox and spam folder.",
    };
  } catch (error) {
    console.error("RESEND VERIFICATION EMAIL FAILED:", error);

    // Generic message avoids revealing whether an account exists.
    return {
      success: true as const,
      message:
        "If this account needs verification, a verification email has been requested. Check your inbox and spam folder.",
    };
  }
}