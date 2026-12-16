
import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import {
  attachProfileImage,
  InvalidProfileImageError,
} from "@/lib/storage/profile-image";

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const mediaId = body?.imageMediaId;

    if (typeof mediaId !== "string" || !mediaId.trim()) {
      return NextResponse.json(
        { error: "A valid uploaded image is required." },
        { status: 400 },
      );
    }

    const imageUrl = await prisma.$transaction(
      (tx) =>
        attachProfileImage(tx, {
          userId: session.user.id,
          mediaId: mediaId.trim(),
        }),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return NextResponse.json({
      success: true,
      imageUrl,
    });
  } catch (error) {
    if (error instanceof InvalidProfileImageError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 },
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "Your profile photo changed at the same time. Please try again." },
        { status: 409 },
      );
    }

    console.error("Attach profile image error:", error);

    return NextResponse.json(
      { error: "Unable to update your profile photo." },
      { status: 500 },
    );
  }
}
