
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
}));

vi.mock("@aws-sdk/client-s3", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@aws-sdk/client-s3")>();

  return {
    ...actual,
    S3Client: class {
      send = mocks.send;
    },
  };
});

import { verifyR2Upload } from "@/lib/storage/r2";

const pngSignature = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pXcAAAAASUVORK5CYII=",
  "base64",
);

const baseInput = {
  key: "users/user-1/profile_image/upload-1/photo.png",
  userId: "user-1",
  purpose: "PROFILE_IMAGE" as const,
  expectedSize: 1024,
  expectedMimeType: "image/png",
};

describe("verifyR2Upload", () => {
  beforeEach(() => {
    mocks.send.mockReset();
    vi.stubEnv("R2_ACCOUNT_ID", "test-account");
    vi.stubEnv("R2_ACCESS_KEY_ID", "test-access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "test-secret");
    vi.stubEnv("R2_BUCKET_NAME", "test-bucket");
    vi.stubEnv(
      "R2_ENDPOINT",
      "https://test-account.r2.cloudflarestorage.com",
    );

    mocks.send.mockResolvedValueOnce({
      ContentLength: 1024,
      ContentType: "image/png",
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts a profile image whose detected signature matches its MIME type", async () => {
    mocks.send.mockResolvedValueOnce({
      Body: {
        transformToByteArray: async () => pngSignature,
      },
    });

    await expect(verifyR2Upload(baseInput)).resolves.toEqual({
      key: baseInput.key,
      size: 1024,
      mimeType: "image/png",
    });

    expect(mocks.send).toHaveBeenCalledTimes(2);

    expect(mocks.send.mock.calls[1][0].input).toMatchObject({
      Bucket: "test-bucket",
      Key: baseInput.key,
      Range: "bytes=0-4100",
    });
  });

    it("rejects a profile image whose actual signature differs from its declared MIME type", async () => {
    mocks.send.mockReset();

    mocks.send
      .mockResolvedValueOnce({
        ContentLength: 1024,
        ContentType: "image/jpeg",
      })
      .mockResolvedValueOnce({
        Body: {
          transformToByteArray: async () => pngSignature,
        },
      });

    await expect(
      verifyR2Upload({
        ...baseInput,
        expectedMimeType: "image/jpeg",
      }),
    ).rejects.toThrow(
      "The uploaded profile image content does not match its declared file type.",
    );
  });
  it("rejects a profile image when R2 returns no response body", async () => {
    mocks.send.mockResolvedValueOnce({
      Body: undefined,
    });

    await expect(
      verifyR2Upload(baseInput),
    ).rejects.toThrow(
      "Uploaded profile image could not be inspected.",
    );
  });

  it("does not perform signature inspection for non-profile uploads", async () => {
    await expect(
      verifyR2Upload({
        key: "users/user-1/social_answer/upload-2/answer.png",
        userId: "user-1",
        purpose: "SOCIAL_ANSWER",
        expectedSize: 1024,
        expectedMimeType: "image/png",
      }),
    ).resolves.toEqual({
      key: "users/user-1/social_answer/upload-2/answer.png",
      size: 1024,
      mimeType: "image/png",
    });

    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
});
