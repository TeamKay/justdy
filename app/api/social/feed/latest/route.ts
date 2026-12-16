import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { getSocialFeedViewer } from "@/lib/social/feed";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Returns only the newest post ID the current viewer is allowed to see.
 * Uses the same visibility policy as the main community feed.
 */
export async function GET() {
  try {
    const viewer = await getSocialFeedViewer();
    const where = viewer.canParticipate
      ? visibleSocialPostWhere(viewer.id)
      : publicSocialPostWhere;

    const latestPost = await prisma.socialPost.findFirst({
      where,
      orderBy: [
        { publishedAt: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      select: { id: true },
    });

    return NextResponse.json(
      { latestPostId: latestPost?.id ?? null },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to check for new posts." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  }
}
