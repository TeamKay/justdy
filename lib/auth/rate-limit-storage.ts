
import { Redis } from "@upstash/redis";
import type { BetterAuthOptions } from "better-auth";

type RateLimitEntry = {
  key: string;
  count: number;
  lastRequest: number;
};

type RateLimitRule = {
  window: number;
  max: number;
};

type RedisClient = Pick<Redis, "get" | "set" | "eval">;

type StorageType = NonNullable<
  NonNullable<BetterAuthOptions["rateLimit"]>["customStorage"]
>;

const REDIS_KEY_PREFIX = "justdy:auth:ratelimit:";

function getRedisKey(key: string): string {
  return `${REDIS_KEY_PREFIX}${key}`;
}

const CONSUME_SCRIPT = `
local key = KEYS[1]
local windowMs = tonumber(ARGV[1])
local maxRequests = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

local raw = redis.call("GET", key)
local entry

if raw then
  entry = cjson.decode(raw)
else
  entry = {
    key = key,
    count = 0,
    lastRequest = now
  }
end

local elapsed = now - tonumber(entry.lastRequest)

if elapsed > windowMs then
  entry.count = 0
end

if tonumber(entry.count) >= maxRequests then
  local ttl = redis.call("PTTL", key)

  if ttl < 0 then
    ttl = windowMs
  end

  return { 0, ttl }
end

entry.count = tonumber(entry.count) + 1
entry.lastRequest = now

redis.call("SET", key, cjson.encode(entry), "PX", windowMs)

return { 1, redis.call("PTTL", key) }
`;

function createRedisClient(): RedisClient {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error(
      "Authentication rate-limit storage is not configured.",
    );
  }

  return new Redis({ url, token });
}

export function createAuthRateLimitStorage(
  redis: RedisClient,
): StorageType & {
  consume: NonNullable<StorageType["consume"]>;
} {
  return {
    async get(key) {
      const value = await redis.get<RateLimitEntry>(
        getRedisKey(key),
      );

      return value ?? null;
    },

    async set(key, value) {
      await redis.set(getRedisKey(key), value);
    },

    async consume(key, rule: RateLimitRule) {
      if (
        !Number.isSafeInteger(rule.window) ||
        rule.window <= 0 ||
        !Number.isSafeInteger(rule.max) ||
        rule.max <= 0
      ) {
        throw new Error(
          "Invalid authentication rate-limit rule.",
        );
      }

      const result = await redis.eval<number[]>(
        CONSUME_SCRIPT,
        [getRedisKey(key)],
        [
          rule.window * 1000,
          rule.max,
          Date.now(),
        ],
      );

      if (
        !Array.isArray(result) ||
        result.length < 2 ||
        (Number(result[0]) !== 0 &&
          Number(result[0]) !== 1)
      ) {
        throw new Error(
          "Invalid authentication rate-limit response.",
        );
      }

      const allowed = Number(result[0]) === 1;
      const ttlMilliseconds = Number(result[1]);

      return {
        allowed,
        retryAfter: allowed
          ? null
          : Math.max(
              1,
              Math.ceil(ttlMilliseconds / 1000),
            ),
      };
    },
  };
}

let storage: StorageType | undefined;

export const authRateLimitStorage: StorageType = {
  async get(key) {
    return getStorage().get(key);
  },

  async set(key, value, update) {
    return getStorage().set(key, value, update);
  },

  async consume(key, rule) {
    return getStorage().consume!(key, rule);
  },
};

function getStorage(): StorageType {
  if (!storage) {
    storage = createAuthRateLimitStorage(
      createRedisClient(),
    );
  }

  return storage;
}
