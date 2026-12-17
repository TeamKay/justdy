import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function getUtcChallengeDate() {
  const now = new Date();

  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
    ),
  );
}

export async function GET() {
  try {
    const challenge = await prisma.dailyChallenge.findFirst({
      where: {
        challengeDate: getUtcChallengeDate(),
        status: "PUBLISHED",
      },
      select: {
        id: true,
      },
    });

    return NextResponse.json(
      {
        available: Boolean(challenge),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("Daily challenge status error:", error);

    return NextResponse.json(
      { available: false },
      { status: 500 },
    );
  }
}