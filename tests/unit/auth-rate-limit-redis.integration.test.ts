
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Redis } from "@upstash/redis";
import { createAuthRateLimitStorage } from "@/lib/auth/rate-limit-storage";

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

const integrationEnabled =
  process.env.RUN_UPSTASH_INTEGRATION_TESTS === "true" &&
  Boolean(url && token);

describe.skipIf(!integrationEnabled)(
  "Upstash authentication rate-limit integration",
  () => {
    const redis = new Redis({ url: url!, token: token! });
    const storage = createAuthRateLimitStorage(redis);

    const testKeys: string[] = [];

    function uniqueKey() {
      const key = `justdy:test:auth-ratelimit:${crypto.randomUUID()}`;
      testKeys.push(key);
      return key;
    }

    const connectionKey = uniqueKey();

    beforeAll(async () => {
      await redis.set(connectionKey, "ok", { ex: 30 });
    });

    afterAll(async () => {
      if (testKeys.length > 0) {
        const rateLimitKeys = testKeys.map(
          (key) => `justdy:auth:ratelimit:${key}`,
        );

        await redis.del(...testKeys, ...rateLimitKeys);
      }
    });

    it("connects to the configured Upstash database", async () => {
      await expect(
        redis.get(connectionKey),
      ).resolves.toBe("ok");
    });

    it("enforces the maximum under concurrent requests", async () => {
      const key = uniqueKey();

      const results = await Promise.all(
        Array.from({ length: 30 }, () =>
          storage.consume(key, {
            window: 60,
            max: 5,
          }),
        ),
      );

      expect(results.filter((result) => result.allowed)).toHaveLength(5);
      expect(results.filter((result) => !result.allowed)).toHaveLength(25);
    });

    it("returns a positive retry-after when the limit is reached", async () => {
      const key = uniqueKey();

      for (let i = 0; i < 2; i++) {
        await storage.consume(key, {
          window: 60,
          max: 2,
        });
      }

      const rejected = await storage.consume(key, {
        window: 60,
        max: 2,
      });

      expect(rejected.allowed).toBe(false);
      expect(rejected.retryAfter).toBeGreaterThan(0);
      expect(rejected.retryAfter).toBeLessThanOrEqual(60);
    });


it("allows requests again after the Redis rate-limit key expires", async () => {
  const key = uniqueKey();

  const first = await storage.consume(key, {
    window: 1,
    max: 1,
  });

  expect(first.allowed).toBe(true);

  const second = await storage.consume(key, {
    window: 1,
    max: 1,
  });

  expect(second.allowed).toBe(false);

  // Wait for the one-second Redis expiration window.
  await new Promise((resolve) => setTimeout(resolve, 1200));

  const third = await storage.consume(key, {
    window: 1,
    max: 1,
  });

  expect(third.allowed).toBe(true);
});

  },
);
