
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  authMock,
  prismaMock,
  arcjetMock,
  ipProtectMock,
  emailProtectMock,
} = vi.hoisted(() => {
  const ipProtectMock = vi.fn();
  const emailProtectMock = vi.fn();

  let ruleIndex = 0;

  return {
    authMock: {
      api: {
        sendVerificationEmail: vi.fn(),
      },
    },
    prismaMock: {
      user: {
        findUnique: vi.fn(),
      },
    },
    arcjetMock: {
      withRule: vi.fn(() => {
        const protect =
          ruleIndex++ === 0 ? ipProtectMock : emailProtectMock;

        return { protect };
      }),
    },
    ipProtectMock,
    emailProtectMock,
  };
});

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("@/lib/arcjet", () => ({
  default: arcjetMock,
  slidingWindow: vi.fn((config) => config),
}));

import { POST } from "@/app/api/auth/resend-verification/route";

const endpoint = "http://localhost/api/auth/resend-verification";

const genericMessage =
  "If this account needs email verification, a verification email will be sent shortly.";

const unverifiedUser = {
  email: "learner@example.com",
  emailVerified: false,
};

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {},
) {
  return new NextRequest(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

async function expectGenericResponse(response: Response) {
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({ message: genericMessage });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
}

describe("Resend verification API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    ipProtectMock.mockResolvedValue({
      isDenied: () => false,
    });

    emailProtectMock.mockResolvedValue({
      isDenied: () => false,
    });

    prismaMock.user.findUnique.mockResolvedValue(unverifiedUser);

    authMock.api.sendVerificationEmail.mockResolvedValue(undefined);
  });

  it("rejects an invalid email address", async () => {
    const response = await POST(
      makeRequest({ email: "not-an-email" }),
    );

    expect(response.status).toBe(400);

    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(ipProtectMock).not.toHaveBeenCalled();
    expect(emailProtectMock).not.toHaveBeenCalled();
    expect(authMock.api.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("rejects a request with an invalid JSON body", async () => {
    const request = new NextRequest(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: "{invalid-json",
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(ipProtectMock).not.toHaveBeenCalled();
  });

  it("applies the IP rate limit before querying the database", async () => {
    const response = await POST(
      makeRequest(
        { email: "learner@example.com" },
        { "x-real-ip": "192.0.2.10" },
      ),
    );

    expect(response.status).toBe(200);

    expect(ipProtectMock).toHaveBeenCalledTimes(1);
    expect(emailProtectMock).toHaveBeenCalledTimes(1);

    expect(ipProtectMock.mock.invocationCallOrder[0]).toBeLessThan(
      prismaMock.user.findUnique.mock.invocationCallOrder[0],
    );

    expect(emailProtectMock.mock.invocationCallOrder[0]).toBeLessThan(
      prismaMock.user.findUnique.mock.invocationCallOrder[0],
    );
  });

  it("does not query the database when the IP rate limit is denied", async () => {
    ipProtectMock.mockResolvedValue({
      isDenied: () => true,
    });

    const response = await POST(
      makeRequest({ email: "learner@example.com" }),
    );

    await expectGenericResponse(response);

    expect(ipProtectMock).toHaveBeenCalledTimes(1);
    expect(emailProtectMock).not.toHaveBeenCalled();
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(authMock.api.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("does not query the database when the email rate limit is denied", async () => {
    emailProtectMock.mockResolvedValue({
      isDenied: () => true,
    });

    const response = await POST(
      makeRequest({ email: "learner@example.com" }),
    );

    await expectGenericResponse(response);

    expect(ipProtectMock).toHaveBeenCalledTimes(1);
    expect(emailProtectMock).toHaveBeenCalledTimes(1);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
    expect(authMock.api.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("uses the normalized email for lookup and rate limiting", async () => {
    const response = await POST(
      makeRequest({ email: "  LEARNER@EXAMPLE.COM  " }),
    );

    expect(response.status).toBe(200);

    expect(emailProtectMock).toHaveBeenCalledWith(
      expect.any(NextRequest),
      {
        fingerprint: expect.stringMatching(/^resend-email-[a-f0-9]{64}$/),
      },
    );

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: {
        email: "learner@example.com",
      },
      select: {
        email: true,
        emailVerified: true,
      },
    });
  });

  it("returns the generic response for an unknown account", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const response = await POST(
      makeRequest({ email: "unknown@example.com" }),
    );

    await expectGenericResponse(response);

    expect(authMock.api.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("returns the generic response for an already verified account", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      email: "learner@example.com",
      emailVerified: true,
    });

    const response = await POST(
      makeRequest({ email: "learner@example.com" }),
    );

    await expectGenericResponse(response);

    expect(authMock.api.sendVerificationEmail).not.toHaveBeenCalled();
  });


it("sends a verification email to an eligible unverified account", async () => {
  const response = await POST(
    makeRequest(
      { email: "learner@example.com" },
      { "x-real-ip": "192.0.2.10" },
    ),
  );

  await expectGenericResponse(response);

  expect(authMock.api.sendVerificationEmail).toHaveBeenCalledWith({
    body: {
      email: "learner@example.com",
      callbackURL: "http://localhost:3000/verification-success",
    },
  });
});


  it("uses the configured application URL for the callback", async () => {
    const previousUrl = process.env.NEXT_PUBLIC_APP_URL;

    process.env.NEXT_PUBLIC_APP_URL = "https://www.justdy.com/";

    try {
      const response = await POST(
        makeRequest({ email: "learner@example.com" }),
      );

      expect(response.status).toBe(200);

      expect(authMock.api.sendVerificationEmail).toHaveBeenCalledWith({
        body: {
          email: "learner@example.com",
          callbackURL:
            "https://www.justdy.com/verification-success",
        },
      });
    } finally {
      if (previousUrl === undefined) {
        delete process.env.NEXT_PUBLIC_APP_URL;
      } else {
        process.env.NEXT_PUBLIC_APP_URL = previousUrl;
      }
    }
  });

  it("does not reveal internal errors when email delivery fails", async () => {
    authMock.api.sendVerificationEmail.mockRejectedValue(
      new Error("Email provider unavailable"),
    );

    const response = await POST(
      makeRequest({ email: "learner@example.com" }),
    );

    await expectGenericResponse(response);
  });

  it("does not expose database errors", async () => {
    prismaMock.user.findUnique.mockRejectedValue(
      new Error("Database connection failed"),
    );

    const response = await POST(
      makeRequest({ email: "learner@example.com" }),
    );

    await expectGenericResponse(response);

    expect(authMock.api.sendVerificationEmail).not.toHaveBeenCalled();
  });
});
