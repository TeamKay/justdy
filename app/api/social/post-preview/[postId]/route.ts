
import { NextResponse } from "next/server";
import { publicSocialPostWhere } from "@/lib/social/access";
import prisma from "@/lib/prisma";
import { createR2DownloadUrl } from "@/lib/storage/r2";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    postId: string;
  }>;
};

export async function GET(
  _request: Request,
  context: RouteContext,
) {
  try {
    const { postId } = await context.params;

    if (!postId?.trim()) {
      return new NextResponse(null, { status: 404 });
    }

    const post = await prisma.socialPost.findFirst({
      where: {
        AND: [
          publicSocialPostWhere,
          { id: postId },
        ],
      },
      select: {
        media: {
          where: {
            media: {
              is: {
                purpose: "SOCIAL_POST",
                status: "ATTACHED",
                type: "IMAGE",
              },
            },
          },
          orderBy: {
            position: "asc",
          },
          take: 1,
          select: {
            media: {
              select: {
                storageKey: true,
              },
            },
          },
        },
      },
    });

    const firstMedia = post?.media[0]?.media;

    if (!firstMedia) {
      return new NextResponse(null, { status: 404 });
    }

    const downloadUrl = await createR2DownloadUrl(
      firstMedia.storageKey,
    );

    return NextResponse.redirect(downloadUrl, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    console.error("Social preview image delivery error:", error);

    return new NextResponse(null, { status: 500 });
  }
}
