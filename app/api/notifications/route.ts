import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function currentUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id ?? null;
}

function safeInternalHref(value: string | null): string | null {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return null;
  }

  try {
    const parsed = new URL(value, "https://justdy.invalid");

    return parsed.origin === "https://justdy.invalid" ? value : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const userId = await currentUserId();

  if (!userId) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        type: true,
        title: true,
        message: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),

    prisma.notification.count({
      where: { userId, readAt: null },
    }),
  ]);

  return NextResponse.json({
    notifications: notifications.map((notification) => ({
      ...notification,
      href: safeInternalHref(notification.href),
    })),
    unreadCount,
  });
}

export async function PATCH(request: NextRequest) {
  const userId = await currentUserId();

  if (!userId) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  const body: unknown = await request.json().catch(() => null);

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return NextResponse.json(
      { error: "Invalid notification request." },
      { status: 400 },
    );
  }

  const payload = body as {
    ids?: unknown;
    markAll?: unknown;
  };

  const markAll = payload.markAll === true;

  let ids: string[] = [];

  if (!markAll) {
    if (
      !Array.isArray(payload.ids) ||
      payload.ids.length === 0 ||
      payload.ids.length > 100 ||
      !payload.ids.every(
        (id): id is string =>
          typeof id === "string" &&
          id.trim().length > 0 &&
          id.length <= 100,
      )
    ) {
      return NextResponse.json(
        { error: "Provide valid notification ids or markAll: true." },
        { status: 400 },
      );
    }

    ids = [...new Set(payload.ids.map((id) => id.trim()))];
  }

  await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...(markAll ? {} : { id: { in: ids } }),
    },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ success: true });
}
