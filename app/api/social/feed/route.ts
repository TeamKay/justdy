import { NextResponse } from "next/server";

import {
  getSocialFeedPostsPage,
  getSocialFeedViewer,
} from "@/lib/social/feed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");

    if (!cursor || cursor.length > 128) {
      return NextResponse.json(
        { error: "A valid feed cursor is required." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const viewer = await getSocialFeedViewer();
    const page = await getSocialFeedPostsPage(viewer, cursor);

    return NextResponse.json(page, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Community feed pagination failed:", error);
    return NextResponse.json(
      { error: "Unable to load more community posts." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
