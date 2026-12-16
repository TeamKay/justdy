import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { authMock, prismaMock } = vi.hoisted(() => ({
  authMock: {
    api: {
      getSession: vi.fn(),
    },
  },
  prismaMock: {
    notification: {
      findMany: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

import { GET, PATCH } from "@/app/api/notifications/route";

const userId = "user-123";

function makePatchRequest(body: string) {
  return new NextRequest("http://localhost/api/notifications", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body,
  });
}

describe("Notifications API privacy", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.api.getSession.mockResolvedValue({
      user: { id: userId },
    });

    prismaMock.notification.findMany.mockResolvedValue([]);
    prismaMock.notification.count.mockResolvedValue(0);
    prismaMock.notification.updateMany.mockResolvedValue({
      count: 1,
    });
  });

  it("rejects unauthenticated notification reads", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
    expect(prismaMock.notification.count).not.toHaveBeenCalled();
  });

  it("retrieves only the authenticated user's notifications", async () => {
    prismaMock.notification.findMany.mockResolvedValue([
      {
        id: "notification-1",
        type: "SOCIAL_FOLLOW",
        title: "New follower",
        message: "Someone followed you.",
        href: "/#community",
        readAt: null,
        createdAt: new Date("2026-12-08T10:00:00.000Z"),
      },
    ]);

    prismaMock.notification.count.mockResolvedValue(1);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.notifications).toHaveLength(1);
    expect(body.unreadCount).toBe(1);

    expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId },
        take: 30,
      }),
    );

    expect(prismaMock.notification.count).toHaveBeenCalledWith({
      where: {
        userId,
        readAt: null,
      },
    });
  });

  it("removes unsafe external notification destinations", async () => {
    prismaMock.notification.findMany.mockResolvedValue([
      {
        id: "safe",
        type: "TEST",
        title: "Safe destination",
        message: "Internal link",
        href: "/#math-challenge",
        readAt: null,
        createdAt: new Date(),
      },
      {
        id: "external",
        type: "TEST",
        title: "External destination",
        message: "External link",
        href: "https://evil.example",
        readAt: null,
        createdAt: new Date(),
      },
      {
        id: "protocol-relative",
        type: "TEST",
        title: "Protocol-relative destination",
        message: "External link",
        href: "//evil.example",
        readAt: null,
        createdAt: new Date(),
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(body.notifications.map((item: { href: string | null }) => item.href))
      .toEqual([
        "/#math-challenge",
        null,
        null,
      ]);
  });

  it("rejects unauthenticated read-state updates", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const response = await PATCH(
      makePatchRequest(JSON.stringify({ markAll: true })),
    );

    expect(response.status).toBe(401);
    expect(prismaMock.notification.updateMany).not.toHaveBeenCalled();
  });

  it("updates only the authenticated user's selected notifications", async () => {
    const response = await PATCH(
      makePatchRequest(
        JSON.stringify({
          ids: ["notification-1", "notification-2"],
        }),
      ),
    );

    expect(response.status).toBe(200);

    expect(prismaMock.notification.updateMany).toHaveBeenCalledWith({
      where: {
        userId,
        readAt: null,
        id: {
          in: ["notification-1", "notification-2"],
        },
      },
      data: {
        readAt: expect.any(Date),
      },
    });
  });

  it("deduplicates notification IDs", async () => {
    await PATCH(
      makePatchRequest(
        JSON.stringify({
          ids: ["notification-1", "notification-1"],
        }),
      ),
    );

    expect(prismaMock.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: {
            in: ["notification-1"],
          },
        }),
      }),
    );
  });

  it("marks all notifications read only for the authenticated user", async () => {
    const response = await PATCH(
      makePatchRequest(JSON.stringify({ markAll: true })),
    );

    expect(response.status).toBe(200);

    expect(prismaMock.notification.updateMany).toHaveBeenCalledWith({
      where: {
        userId,
        readAt: null,
      },
      data: {
        readAt: expect.any(Date),
      },
    });
  });

  it("rejects malformed JSON", async () => {
    const response = await PATCH(makePatchRequest("{"));

    expect(response.status).toBe(400);
    expect(prismaMock.notification.updateMany).not.toHaveBeenCalled();
  });

  it("rejects invalid notification ID arrays", async () => {
    const response = await PATCH(
      makePatchRequest(
        JSON.stringify({
          ids: ["notification-1", 123],
        }),
      ),
    );

    expect(response.status).toBe(400);
    expect(prismaMock.notification.updateMany).not.toHaveBeenCalled();
  });

  it("rejects empty and oversized notification ID arrays", async () => {
    const emptyResponse = await PATCH(
      makePatchRequest(JSON.stringify({ ids: [] })),
    );

    const oversizedResponse = await PATCH(
      makePatchRequest(
        JSON.stringify({
          ids: Array.from({ length: 101 }, (_, index) => `id-${index}`),
        }),
      ),
    );

    expect(emptyResponse.status).toBe(400);
    expect(oversizedResponse.status).toBe(400);
    expect(prismaMock.notification.updateMany).not.toHaveBeenCalled();
  });
});
