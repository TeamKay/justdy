
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getActiveSocialViewer: vi.fn(),
  visibleSocialPostWhere: vi.fn(),
  socialPostFindFirst: vi.fn(),
  transaction: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
  createEvent: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    socialPost: {
      findFirst: mocks.socialPostFindFirst,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/social/access", () => ({
  getActiveSocialViewer: mocks.getActiveSocialViewer,
  visibleSocialPostWhere: mocks.visibleSocialPostWhere,
}));

import { recordVideoWatchEvent } from "@/app/actions/video-watch";

const validInput = {
  postId: "post-1",
  sessionKey: "abcdefghijklmnop1234",
  event: "PLAY" as const,
  provider: "DIRECT" as const,
};

const existingSession = {
  id: "watch-session-1",
  postId: "post-1",
  maxProgressPercent: 95,
  impressionAt: new Date(),
  firstPlayedAt: new Date(),
  completedAt: null,
  skippedAt: null,
  updatedAt: new Date(Date.now() - 5_000),
};

type MockTransaction = {
  videoWatchSession: {
    findUnique: typeof mocks.findUnique;
    upsert: typeof mocks.upsert;
  };
  videoWatchEvent: {
    create: typeof mocks.createEvent;
  };
};

describe("recordVideoWatchEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.getSession.mockResolvedValue({
      user: { id: "user-1" },
    });

    mocks.getActiveSocialViewer.mockResolvedValue({
      id: "user-1",
    });

    mocks.visibleSocialPostWhere.mockReturnValue({});

    mocks.socialPostFindFirst.mockResolvedValue({
      id: "post-1",
    });

    mocks.findUnique.mockResolvedValue(null);

    mocks.upsert.mockResolvedValue({
      id: "watch-session-1",
    });

    mocks.createEvent.mockResolvedValue({
      id: "event-1",
    });

    mocks.transaction.mockImplementation(
      async (
        callback: (tx: MockTransaction) => Promise<unknown>,
      ) =>
        callback({
          videoWatchSession: {
            findUnique: mocks.findUnique,
            upsert: mocks.upsert,
          },
          videoWatchEvent: {
            create: mocks.createEvent,
          },
        }),
    );
  });

  describe("authentication and validation", () => {
    it("rejects unauthenticated users", async () => {
      mocks.getSession.mockResolvedValue(null);

      const result = await recordVideoWatchEvent(validInput);

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("rejects null input without throwing", async () => {
      const result = await recordVideoWatchEvent(
        null as unknown as typeof validInput,
      );

      expect(result.success).toBe(false);
    });

    it("rejects invalid session keys", async () => {
      const result = await recordVideoWatchEvent({
        ...validInput,
        sessionKey: "invalid",
      });

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("rejects an inactive social profile", async () => {
      mocks.getActiveSocialViewer.mockResolvedValue(null);

      const result = await recordVideoWatchEvent(validInput);

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("rejects inaccessible video posts", async () => {
      mocks.socialPostFindFirst.mockResolvedValue(null);

      const result = await recordVideoWatchEvent(validInput);

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("rejects invalid event types", async () => {
      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "INVALID" as never,
      });

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("rejects invalid providers", async () => {
      const result = await recordVideoWatchEvent({
        ...validInput,
        provider: "INVALID" as never,
      });

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it.each([
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1,
      "100",
    ])("rejects invalid watched duration: %s", async (watchedMs) => {
      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "PROGRESS",
        watchedMs: watchedMs as number,
      });

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it.each([
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1,
      "50",
    ])("rejects invalid progress percentage: %s", async (progressPercent) => {
      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "PROGRESS",
        progressPercent: progressPercent as number,
      });

      expect(result.success).toBe(false);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("uses the authenticated user's identity for the post visibility check", async () => {
      await recordVideoWatchEvent(validInput);

      expect(mocks.visibleSocialPostWhere).toHaveBeenCalledWith("user-1");
      expect(mocks.socialPostFindFirst).toHaveBeenCalled();
    });
  });

  describe("video completion integrity", () => {
    it("rejects completion without a previous PLAY event", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        firstPlayedAt: null,
      });

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "COMPLETE",
        watchedMs: 5_000,
        progressPercent: 100,
      });

      expect(result.success).toBe(false);
      expect(mocks.upsert).not.toHaveBeenCalled();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });

    it("rejects completion below 90% progress", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        maxProgressPercent: 89,
      });

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "COMPLETE",
        watchedMs: 5_000,
        progressPercent: 100,
      });

      expect(result.success).toBe(false);
      expect(mocks.upsert).not.toHaveBeenCalled();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });

    it("accepts completion after PLAY and at least 90% progress", async () => {
      mocks.findUnique.mockResolvedValue(existingSession);

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "COMPLETE",
        watchedMs: 5_000,
        progressPercent: 100,
      });

      expect(result.success).toBe(true);
      expect(mocks.upsert).toHaveBeenCalledOnce();
      expect(mocks.createEvent).toHaveBeenCalledOnce();
    });

    it("does not process an already completed session again", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        completedAt: new Date(),
        maxProgressPercent: 100,
      });

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "COMPLETE",
        watchedMs: 5_000,
        progressPercent: 100,
      });

      expect(result.success).toBe(true);
      expect(mocks.upsert).not.toHaveBeenCalled();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });
  });

  describe("progress integrity", () => {
    it("rejects progress before a PLAY event", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        firstPlayedAt: null,
      });

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "PROGRESS",
        watchedMs: 5_000,
        progressPercent: 50,
      });

      expect(result.success).toBe(false);
      expect(mocks.upsert).not.toHaveBeenCalled();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });

    it("rejects progress when no playback session exists", async () => {
      mocks.findUnique.mockResolvedValue(null);

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "PROGRESS",
        watchedMs: 5_000,
        progressPercent: 50,
      });

      expect(result.success).toBe(false);
      expect(mocks.upsert).not.toHaveBeenCalled();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });

    it("caps credited watch duration at 15 seconds", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        updatedAt: new Date(Date.now() - 30_000),
      });

      await recordVideoWatchEvent({
        ...validInput,
        event: "PROGRESS",
        watchedMs: 20_000,
        progressPercent: 50,
      });

      const eventData = mocks.createEvent.mock.calls[0][0].data;

      expect(eventData.watchedDurationMs).toBe(15_000);
    });

    it("limits credited duration to elapsed time plus the two-second allowance", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        updatedAt: new Date(Date.now() - 1_000),
      });

      await recordVideoWatchEvent({
        ...validInput,
        event: "PROGRESS",
        watchedMs: 15_000,
        progressPercent: 50,
      });

      const eventData = mocks.createEvent.mock.calls[0][0].data;

      expect(eventData.watchedDurationMs).toBeLessThanOrEqual(3_000);
      expect(eventData.watchedDurationMs).toBeGreaterThanOrEqual(2_000);
    });
  });

  describe("duplicate event protection", () => {
    it("does not create a duplicate impression event", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        impressionAt: new Date(),
      });

      const result = await recordVideoWatchEvent({
        ...validInput,
        event: "IMPRESSION",
      });

      expect(result.success).toBe(true);
      expect(mocks.upsert).toHaveBeenCalledOnce();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });

    it("does not create a duplicate PLAY event", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        firstPlayedAt: new Date(),
      });

      const result = await recordVideoWatchEvent(validInput);

      expect(result.success).toBe(true);
      expect(mocks.upsert).toHaveBeenCalledOnce();
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });
  });

  describe("session ownership", () => {
    it("rejects reuse of a session key for another post", async () => {
      mocks.findUnique.mockResolvedValue({
        ...existingSession,
        postId: "another-post",
      });

      const result = await recordVideoWatchEvent(validInput);

      expect(result.success).toBe(false);
      expect(mocks.createEvent).not.toHaveBeenCalled();
    });

    it("attributes the saved session and event to the authenticated user", async () => {
      await recordVideoWatchEvent(validInput);

      const upsertData = mocks.upsert.mock.calls[0][0];

      expect(upsertData.where.userId_sessionKey.userId).toBe("user-1");
      expect(upsertData.create.userId).toBe("user-1");

      const eventData = mocks.createEvent.mock.calls[0][0].data;

      expect(eventData.userId).toBe("user-1");
    });
  });
});
