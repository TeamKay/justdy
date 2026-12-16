import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  attachProfileImage,
  InvalidProfileImageError,
} from "@/lib/storage/profile-image";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  mediaUpdateMany: vi.fn(),
  mediaUpdate: vi.fn(),
  userUpdate: vi.fn(),
}));

const tx = {
  uploadedMedia: {
    findFirst: mocks.findFirst,
    updateMany: mocks.mediaUpdateMany,
    update: mocks.mediaUpdate,
  },
  user: {
    update: mocks.userUpdate,
  },
};

describe("attachProfileImage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findFirst.mockResolvedValue({ id: "new-media-1" });
    mocks.mediaUpdateMany.mockResolvedValue({ count: 1 });
    mocks.mediaUpdate.mockResolvedValue({});
    mocks.userUpdate.mockResolvedValue({});
  });

  it("verifies and attaches the new image while retiring previous images", async () => {
    const result = await attachProfileImage(tx as never, {
      userId: "user-1",
      mediaId: "new-media-1",
    });

    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: {
        id: "new-media-1",
        uploaderId: "user-1",
        purpose: "PROFILE_IMAGE",
        type: "IMAGE",
        status: "UPLOADED",
      },
      select: { id: true },
    });

    expect(mocks.mediaUpdateMany).toHaveBeenCalledWith({
      where: {
        uploaderId: "user-1",
        purpose: "PROFILE_IMAGE",
        type: "IMAGE",
        status: "ATTACHED",
        id: { not: "new-media-1" },
      },
      data: { status: "DELETING" },
    });

    expect(mocks.mediaUpdate).toHaveBeenCalledWith({
      where: { id: "new-media-1" },
      data: { status: "ATTACHED" },
    });

    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: {
        imageUrl: "/api/storage/profile-image/user-1",
      },
    });

    expect(result).toBe("/api/storage/profile-image/user-1");

    expect(mocks.mediaUpdateMany.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.mediaUpdate.mock.invocationCallOrder[0]);

    expect(mocks.mediaUpdate.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.userUpdate.mock.invocationCallOrder[0]);
  });

  it("rejects media that does not belong to the user or is not eligible", async () => {
    mocks.findFirst.mockResolvedValue(null);

    await expect(
      attachProfileImage(tx as never, {
        userId: "user-1",
        mediaId: "invalid-media",
      }),
    ).rejects.toBeInstanceOf(InvalidProfileImageError);

    expect(mocks.mediaUpdateMany).not.toHaveBeenCalled();
    expect(mocks.mediaUpdate).not.toHaveBeenCalled();
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("does not update the user if retiring previous images fails", async () => {
    mocks.mediaUpdateMany.mockRejectedValue(
      new Error("Database update failed"),
    );

    await expect(
      attachProfileImage(tx as never, {
        userId: "user-1",
        mediaId: "new-media-1",
      }),
    ).rejects.toThrow("Database update failed");

    expect(mocks.mediaUpdate).not.toHaveBeenCalled();
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });
});
