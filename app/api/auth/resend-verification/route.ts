
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createHash } from "node:crypto";
import arcjet, { slidingWindow } from "@/lib/arcjet";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

const resendSchema = z.object({
  email: z.string().trim().email().max(254),
});

const genericResponse = {
  message:
    "If this account needs email verification, a verification email will be sent shortly.",
};

const noStoreHeaders = {
  "Cache-Control": "no-store",
};

const resendIpRateLimit = arcjet.withRule(
  slidingWindow({
    mode: "LIVE",
    interval: "2m",
    max: 5,
  }),
);

const resendEmailRateLimit = arcjet.withRule(
  slidingWindow({
    mode: "LIVE",
    interval: "15m",
    max: 3,
  }),
);

function hashEmail(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}

function genericSuccessResponse() {
  return NextResponse.json(genericResponse, {
    status: 200,
    headers: noStoreHeaders,
  });
}

export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate the request body.
    const body = await request.json().catch(() => null);
    const parsed = resendSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        {
          status: 400,
          headers: noStoreHeaders,
        },
      );
    }

    // 2. Normalize the email before rate limiting.
    const email = parsed.data.email.toLowerCase();

    // 3. Apply the IP-based rate limit BEFORE querying the database.
    const ipFingerprint =
      request.headers.get("x-real-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "resend-verification-unknown";

    const ipDecision = await resendIpRateLimit.protect(request, {
      fingerprint: ipFingerprint,
    });

    if (ipDecision.isDenied()) {
      return genericSuccessResponse();
    }

    // 4. Apply the normalized-email rate limit.
    // Hashing prevents the plain email address from appearing in the fingerprint.
    const emailDecision = await resendEmailRateLimit.protect(request, {
      fingerprint: `resend-email-${hashEmail(email)}`,
    });

    if (emailDecision.isDenied()) {
      return genericSuccessResponse();
    }

    // 5. Only query the database after both rate-limit checks pass.
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        email: true,
        emailVerified: true,
      },
    });

    // Keep the response identical for unknown and already-verified accounts.
    if (!user || user.emailVerified) {
      return genericSuccessResponse();
    }

    // 6. Resolve the application URL.
    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.BETTER_AUTH_URL ||
      process.env.APP_URL ||
      request.nextUrl.origin
    ).replace(/\/$/, "");

    // 7. Send the verification email.
    await auth.api.sendVerificationEmail({
      body: {
        email,
        callbackURL: `${appUrl}/verification-success`,
      },
    });

    return genericSuccessResponse();
  } catch (error) {
    console.error("RESEND VERIFICATION REQUEST FAILED:", error);

    // Do not reveal whether an account exists or expose internal errors.
    return genericSuccessResponse();
  }
}
