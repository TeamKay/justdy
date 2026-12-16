import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, headersMock, findUniqueMock } = vi.hoisted(() => ({
  authMock: {
    api: {
      getSession: vi.fn(),
    },
  },
  headersMock: vi.fn(),
  findUniqueMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: findUniqueMock,
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: headersMock,
}));

import { requireSocialModerator } from "@/lib/social/admin-authorization";

const session = {
  user: {
    id: "admin-123",
  },
};

const activeAdministrator = {
  id: "admin-123",
  role: "ADMIN",
  status: "Active",
  emailVerified: true,
};

describe("requireSocialModerator", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    headersMock.mockResolvedValue(new Headers());
    authMock.api.getSession.mockResolvedValue(session);
    findUniqueMock.mockResolvedValue(activeAdministrator);
  });

  it("rejects a request without an authenticated session", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    await expect(requireSocialModerator()).rejects.toThrow(
      "Please sign in again.",
    );

    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  it("rejects a session without a user ID", async () => {
    authMock.api.getSession.mockResolvedValue({
      user: {},
    });

    await expect(requireSocialModerator()).rejects.toThrow(
      "Please sign in again.",
    );

    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  it("rejects a user who does not exist in the database", async () => {
    findUniqueMock.mockResolvedValue(null);

    await expect(requireSocialModerator()).rejects.toThrow(
      "Verified administrator access is required.",
    );
  });

  it("rejects a non-administrator", async () => {
    findUniqueMock.mockResolvedValue({
      ...activeAdministrator,
      role: "LEARNER",
    });

    await expect(requireSocialModerator()).rejects.toThrow(
      "Verified administrator access is required.",
    );
  });

  it("rejects a suspended administrator", async () => {
    findUniqueMock.mockResolvedValue({
      ...activeAdministrator,
      status: "Suspended",
    });

    await expect(requireSocialModerator()).rejects.toThrow(
      "Verified administrator access is required.",
    );
  });

  it("rejects an administrator with an unverified email", async () => {
    findUniqueMock.mockResolvedValue({
      ...activeAdministrator,
      emailVerified: false,
    });

    await expect(requireSocialModerator()).rejects.toThrow(
      "Verified administrator access is required.",
    );
  });

  it("allows an active administrator with a verified email", async () => {
    const result = await requireSocialModerator();

    expect(result).toEqual(activeAdministrator);

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: {
        id: "admin-123",
      },
      select: {
        id: true,
        role: true,
        status: true,
        emailVerified: true,
      },
    });
  });

  it("uses the authenticated session ID rather than a client-supplied ID", async () => {
    await requireSocialModerator();

    expect(findUniqueMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "admin-123",
        },
      }),
    );
  });
});
