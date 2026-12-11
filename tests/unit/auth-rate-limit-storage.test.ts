
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAuthRateLimitStorage,
} from "@/lib/auth/rate-limit-storage";

describe("Authentication Redis rate-limit storage", () => {
  let redis: {
    get: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    eval: ReturnType<typeof vi.fn>;
  };

let storage: ReturnType<typeof createAuthRateLimitStorage>;

  beforeEach(() => {
    vi.clearAllMocks();

    redis = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue("OK"),
      eval: vi.fn().mockResolvedValue([1, 60000]),
    };

    storage = createAuthRateLimitStorage(redis as never);
  });

  describe("consume", () => {
    it("allows a request when Redis reports the limit is not reached", async () => {
      const result = await storage.consume("test-key", {
        window: 60,
        max: 5,
      });

      expect(result).toEqual({
        allowed: true,
        retryAfter: null,
      });

      expect(redis.eval).toHaveBeenCalledTimes(1);
    });

    it("rejects a request when Redis reports the limit is reached", async () => {
      redis.eval.mockResolvedValue([0, 25000]);

      const result = await storage.consume("test-key", {
        window: 60,
        max: 5,
      });

      expect(result).toEqual({
        allowed: false,
        retryAfter: 25,
      });
    });

    it("rounds retry-after up to the next whole second", async () => {
      redis.eval.mockResolvedValue([0, 1250]);

      const result = await storage.consume("test-key", {
        window: 60,
        max: 5,
      });

      expect(result.retryAfter).toBe(2);
    });

    it("never returns a retry-after below one second", async () => {
      redis.eval.mockResolvedValue([0, 0]);

      const result = await storage.consume("test-key", {
        window: 60,
        max: 5,
      });

      expect(result.retryAfter).toBe(1);
    });

    it("passes the key and numeric rate-limit arguments to Redis", async () => {
      await storage.consume("login-key", {
        window: 60,
        max: 3,
      });

      const [script, keys, args] = redis.eval.mock.calls[0];

      expect(typeof script).toBe("string");
     expect(keys).toEqual(["justdy:auth:ratelimit:login-key"]);
      expect(args).toHaveLength(3);
      expect(args[0]).toBe(60000);
      expect(args[1]).toBe(3);
      expect(typeof args[2]).toBe("number");
    });

    it("rejects invalid window values before contacting Redis", async () => {
      await expect(
        storage.consume("test-key", {
          window: 0,
          max: 5,
        }),
      ).rejects.toThrow("Invalid authentication rate-limit rule.");

      expect(redis.eval).not.toHaveBeenCalled();
    });

    it("rejects invalid maximum request counts", async () => {
      await expect(
        storage.consume("test-key", {
          window: 60,
          max: -1,
        }),
      ).rejects.toThrow("Invalid authentication rate-limit rule.");

      expect(redis.eval).not.toHaveBeenCalled();
    });

    it("rejects malformed Redis responses", async () => {
      redis.eval.mockResolvedValue("invalid");

      await expect(
        storage.consume("test-key", {
          window: 60,
          max: 5,
        }),
      ).rejects.toThrow("Invalid authentication rate-limit response.");
    });

    it("propagates Redis failures instead of bypassing rate limiting", async () => {
      redis.eval.mockRejectedValue(
        new Error("Redis connection failed"),
      );

      await expect(
        storage.consume("test-key", {
          window: 60,
          max: 5,
        }),
      ).rejects.toThrow("Redis connection failed");
    });
  });

  describe("get and set", () => {
   it("returns null when the key does not exist", async () => {
  redis.get.mockResolvedValue(null);

  await expect(storage.get("missing-key")).resolves.toBeNull();

  expect(redis.get).toHaveBeenCalledWith(
    "justdy:auth:ratelimit:missing-key",
  );
});

    it("returns an existing rate-limit entry", async () => {
      const entry = {
        key: "login-key",
        count: 2,
        lastRequest: 123456,
      };

      redis.get.mockResolvedValue(entry);

      await expect(storage.get("login-key")).resolves.toEqual(entry);
    });

    it("stores a rate-limit entry", async () => {
      const entry = {
        key: "login-key",
        count: 2,
        lastRequest: 123456,
      };

      await storage.set("login-key", entry);

     expect(redis.set).toHaveBeenCalledWith(
  "justdy:auth:ratelimit:login-key",
  entry,
);
    });
  });
});
