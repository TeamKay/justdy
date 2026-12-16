
import arcjet, { createMiddleware, detectBot } from "@arcjet/next";
import { env } from "./lib/env";
import { NextRequest, NextResponse } from "next/server";

const isProduction = process.env.NODE_ENV === "production";

/*
 * Existing global bot protection.
 * Preserve the current allowed bot categories.
 */
const aj = arcjet({
  key: env.ARCJET_KEY!,
  rules: [
    detectBot({
      mode: "LIVE",
      allow: [
        "CATEGORY:SEARCH_ENGINE",
        "CATEGORY:MONITOR",
        "CATEGORY:PREVIEW",
        "STRIPE_WEBHOOK",
      ],
    }),
  ],
});

function isPublicRoute(pathname: string) {
  return (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/session") ||
    pathname === "/verify-email-notice" ||
    pathname === "/verify-request" ||
    pathname === "/application-under-review"
  );
}

async function handleRequest(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicRoute(pathname)) {
    return NextResponse.next();
  }

  /*
   * Middleware intentionally does not perform authentication
   * or role-based redirects.
   *
   * The link-preview endpoint is excluded from this middleware
   * matcher because its API route will perform its own combined
   * Arcjet bot-detection and rate-limit check.
   */

  return NextResponse.next();
}

export default isProduction
  ? createMiddleware(aj, handleRequest)
  : handleRequest;

export const config = {
  matcher: [
    "/((?!api/social/link-preview(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)$).*)",
  ],
};
