
/* eslint-disable @next/next/no-img-element */

import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { getPublicSocialPostMetadata } from "@/lib/social/post-metadata";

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
    const post = await getPublicSocialPostMetadata(postId);

    if (!post || post.image) {
      return new NextResponse(null, { status: 404 });
    }

    const baseUrl = (
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    ).replace(/\/$/, "");

    const [backgroundResponse, logoResponse] = await Promise.all([
     fetch(`${baseUrl}/images/justdy-chalkboard-background-preview.jpg`),
      fetch(`${baseUrl}/images/logo.png`),
    ]);

    if (!backgroundResponse.ok || !logoResponse.ok) {
      throw new Error("Unable to load Justdy preview assets.");
    }

   const backgroundBuffer = await backgroundResponse.arrayBuffer();
  const logoBuffer = await logoResponse.arrayBuffer();

const background = `data:image/jpeg;base64,${Buffer.from(backgroundBuffer).toString("base64")}`;
  const logo = `data:image/png;base64,${Buffer.from(logoBuffer).toString("base64")}`;

    const excerpt =
      post.description.length > 150
        ? `${post.description.slice(0, 147)}...`
        : post.description;

    return new ImageResponse(
      (
        <div
          style={{
            width: "1200px",
            height: "630px",
            display: "flex",
            position: "relative",
            backgroundColor: "#18352F",
            color: "white",
            overflow: "hidden",
          }}
        >
          <img
            src={background}
            alt=""
            width="1200"
            height="630"
            style={{
              position: "absolute",
              inset: 0,
              width: "1200px",
              height: "630px",
              objectFit: "cover",
            }}
          />

          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              padding: "54px 64px",
              background:
                "linear-gradient(90deg, rgba(20,20,20,0.78), rgba(20,20,20,0.25))",
            }}
          >
            <div style={{ display: "flex", alignItems: "center" }}>
              <img
                src={logo}
                alt="Justdy logo"
                width="88"
                height="88"
                style={{
                  width: "88px",
                  height: "88px",
                  objectFit: "contain",
                  borderRadius: "16px",
                }}
              />

              <span
                style={{
                  marginLeft: "20px",
                  fontSize: "34px",
                  fontWeight: 700,
                }}
              >
                Justdy Learning Community
              </span>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                maxWidth: "1000px",
              }}
            >
             <div
                style={{
                  display: "flex",
                  fontSize: "23px",
                  color: "#D5F5E9",
                  marginBottom: "18px",
                }}
              >
                Shared by {post.authorName}
              </div>

              <div
                style={{
                  display: "flex",
                  fontSize: "43px",
                  fontWeight: 700,
                  lineHeight: 1.25,
                  overflow: "hidden",
                }}
              >
                {excerpt}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: "23px",
                color: "#D5F5E9",
              }}
            >
              Learn together. Grow together.
            </div>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
        headers: {
          "Cache-Control": "public, max-age=300, s-maxage=3600",
        },
      },
    );
  } catch (error) {
    console.error("Social fallback preview generation error:", error);

    return new NextResponse(null, { status: 500 });
  }
}
