
import { EventEmitter } from "node:events";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";


type MockIncomingResponse = EventEmitter & {
  statusCode: number;
  headers: Record<string, string>;
  resume: ReturnType<typeof vi.fn>;
};

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  httpRequest: vi.fn(),
  httpsRequest: vi.fn(),
  arcjetProtect: vi.fn(),
  currentResponseCallback: null as
    | ((response: MockIncomingResponse) => void)
    | null,
  currentRequestOptions: null as Record<string, unknown> | null,
}));

vi.mock("node:dns/promises", () => ({
  lookup: mocks.lookup,
}));

vi.mock("node:http", async () => {
  const actual = await vi.importActual<typeof import("node:http")>("node:http");

  return {
    ...actual,
    default: {
      ...actual,
      request: mocks.httpRequest,
    },
  };
});

vi.mock("@arcjet/next", () => ({
  default: vi.fn(() => ({
    protect: mocks.arcjetProtect,
  })),
  fixedWindow: vi.fn(() => ({ type: "fixedWindow" })),
  detectBot: vi.fn(() => ({ type: "detectBot" })),
}));

vi.mock("node:https", async () => {
  const actual = await vi.importActual<typeof import("node:https")>("node:https");

  return {
    ...actual,
    default: {
      ...actual,
      request: mocks.httpsRequest,
    },
  };
});

import { GET } from "@/app/api/social/link-preview/route";
import { NextRequest } from "next/server";

function makeRequest(url: string) {
  return new NextRequest(
    `http://localhost/api/social/link-preview?url=${encodeURIComponent(url)}`,
  );
}

function makeResponse(options?: {
  statusCode?: number;
  contentType?: string;
  location?: string;
  contentLength?: string;
  body?: string | Buffer;
}) {
  const response = new EventEmitter() as MockIncomingResponse;

  response.statusCode = options?.statusCode ?? 200;
  response.headers = {
    "content-type": options?.contentType ?? "text/html; charset=utf-8",
    ...(options?.location ? { location: options.location } : {}),
    ...(options?.contentLength
      ? { "content-length": options.contentLength }
      : {}),
  };
  response.resume = vi.fn();

  const body = options?.body ?? "<html><title>Example</title></html>";

  return { response, body };
}

function mockNetworkResponse(
  options?: {
    statusCode?: number;
    contentType?: string;
    location?: string;
    contentLength?: string;
    body?: string | Buffer;
    emitTimeout?: boolean;
    emitRequestError?: boolean;
    emitResponseError?: boolean;
    emitResponseAborted?: boolean;
  },
  protocol: "http:" | "https:" = "https:",
) {
  const mocked = makeResponse(options);

  const request = new EventEmitter() as EventEmitter & {
    end: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };

  request.destroy = vi.fn();
  request.end = vi.fn(() => {
    queueMicrotask(() => {
      if (options?.emitTimeout) {
        request.emit("timeout");
        return;
      }

      if (options?.emitRequestError) {
        request.emit("error", new Error("Mock request failure"));
        return;
      }

      mocks.currentResponseCallback?.(mocked.response);

      if (options?.emitResponseAborted) {
        mocked.response.emit("aborted");
        return;
      }

      if (
        options?.emitResponseError &&
        options.statusCode === undefined
      ) {
        mocked.response.emit("error", new Error("Mock response failure"));
        return;
      }

      if (
        options?.statusCode === undefined ||
        (options.statusCode >= 200 &&
          options.statusCode < 300 &&
          mocked.response.headers["content-type"].includes("text/html"))
      ) {
        const body = Buffer.isBuffer(mocked.body)
          ? mocked.body
          : Buffer.from(mocked.body);

        mocked.response.emit("data", body);
        mocked.response.emit("end");
      }
    });
  });

  const requestMock =
    protocol === "https:" ? mocks.httpsRequest : mocks.httpRequest;

  requestMock.mockImplementationOnce(
  (
    requestOptions: unknown,
    callback: (response: MockIncomingResponse) => void,
  ) => {
    mocks.currentRequestOptions =
      requestOptions as Record<string, unknown>;

    mocks.currentResponseCallback = callback;
    return request;
  },
);

  return request;
}

function makeArcjetDecision(options?: {
  denied?: boolean;
  errored?: boolean;
  rateLimited?: boolean;
}) {
  return {
    isDenied: () => options?.denied ?? false,
    isErrored: () => options?.errored ?? false,
    reason: {
      isRateLimit: () => options?.rateLimited ?? false,
    },
  };
}

describe("Social external link preview API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.arcjetProtect.mockResolvedValue(makeArcjetDecision());
    mocks.currentResponseCallback = null;
    mocks.currentRequestOptions = null;

    mocks.lookup.mockResolvedValue([
      {
        address: "93.184.216.34",
        family: 4,
      },
    ]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });


  describe("Arcjet security protection", () => {
    it("allows a permitted production request through one Arcjet check", async () => {
      vi.stubEnv("NODE_ENV", "production");

      mockNetworkResponse({
        body: "<html><title>Protected Example</title></html>",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(200);
      expect(mocks.arcjetProtect).toHaveBeenCalledTimes(1);
      expect(mocks.lookup).toHaveBeenCalledTimes(1);
      expect(mocks.httpsRequest).toHaveBeenCalledTimes(1);
    });

    it("returns 429 when the rate limit is exceeded", async () => {
      vi.stubEnv("NODE_ENV", "production");

      mocks.arcjetProtect.mockResolvedValueOnce(
        makeArcjetDecision({
          denied: true,
          rateLimited: true,
        }),
      );

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(429);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("retry-after")).toBe("60");

      expect(mocks.arcjetProtect).toHaveBeenCalledTimes(1);
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.httpRequest).not.toHaveBeenCalled();
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });

    it("returns 403 when bot detection denies the request", async () => {
      vi.stubEnv("NODE_ENV", "production");

      mocks.arcjetProtect.mockResolvedValueOnce(
        makeArcjetDecision({
          denied: true,
          rateLimited: false,
        }),
      );

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(403);
      expect(response.headers.get("cache-control")).toBe("no-store");

      expect(mocks.arcjetProtect).toHaveBeenCalledTimes(1);
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.httpRequest).not.toHaveBeenCalled();
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });

    it("returns 503 when Arcjet evaluation reports an error", async () => {
      vi.stubEnv("NODE_ENV", "production");

      mocks.arcjetProtect.mockResolvedValueOnce(
        makeArcjetDecision({
          errored: true,
        }),
      );

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("retry-after")).toBe("30");

      expect(mocks.arcjetProtect).toHaveBeenCalledTimes(1);
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.httpRequest).not.toHaveBeenCalled();
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });

    it("returns 503 when the Arcjet protection call throws", async () => {
      vi.stubEnv("NODE_ENV", "production");

      mocks.arcjetProtect.mockRejectedValueOnce(
        new Error("Mock Arcjet failure"),
      );

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(503);
      expect(mocks.arcjetProtect).toHaveBeenCalledTimes(1);
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.httpRequest).not.toHaveBeenCalled();
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });

    it("does not enforce Arcjet in development", async () => {
      vi.stubEnv("NODE_ENV", "development");

      mockNetworkResponse({
        body: "<html><title>Development Example</title></html>",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(200);
      expect(mocks.arcjetProtect).not.toHaveBeenCalled();
      expect(mocks.lookup).toHaveBeenCalledTimes(1);
      expect(mocks.httpsRequest).toHaveBeenCalledTimes(1);
    });
  });


  describe("URL validation", () => {
    it("returns 400 when the URL is missing", async () => {
      const response = await GET(
        new NextRequest("http://localhost/api/social/link-preview"),
      );

      expect(response.status).toBe(400);
      expect(mocks.lookup).not.toHaveBeenCalled();
    });

    it("returns 400 when the URL is too long", async () => {
      const response = await GET(
        makeRequest(`https://example.com/${"a".repeat(2050)}`),
      );

      expect(response.status).toBe(400);
      expect(mocks.lookup).not.toHaveBeenCalled();
    });

    describe("special-purpose IPv4 addresses", () => {
  it.each([
    "0.1.2.3",
    "100.64.0.1",
    "169.254.1.1",
    "192.0.2.1",
    "192.88.99.1",
    "198.18.0.1",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "240.0.0.1",
  ])("rejects non-public IPv4 address %s", async (address) => {
    const response = await GET(
      makeRequest(`http://${address}/`),
    );

    expect(response.status).toBe(422);
    expect(mocks.httpRequest).not.toHaveBeenCalled();
    expect(mocks.httpsRequest).not.toHaveBeenCalled();
  });

    describe("special-purpose IPv6 addresses", () => {
      it.each([
        "::",
        "::1",
        "fc00::1",
        "fe80::1",
        "ff02::1",
        "2001:db8::1",
        "2001::1",
        "::ffff:127.0.0.1",
      ])("rejects non-public IPv6 address %s", async (address) => {
        const response = await GET(
          makeRequest(`http://[${address}]/`),
        );

        expect(response.status).toBe(422);
        expect(mocks.httpRequest).not.toHaveBeenCalled();
        expect(mocks.httpsRequest).not.toHaveBeenCalled();
      });
    });

    it("rejects a hostname when any IPv6 DNS result is unsafe", async () => {
      mocks.lookup.mockResolvedValue([
        { address: "93.184.216.34", family: 4 },
        { address: "fd00::1", family: 6 },
      ]);

      const response = await GET(makeRequest("https://example.com"));

      expect(response.status).toBe(422);
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });
  });

it("times out when DNS resolution takes too long", async () => {
  vi.useFakeTimers();

  let resolveLookup!: (
    records: Array<{ address: string; family: number }>
  ) => void;

  mocks.lookup.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveLookup = resolve;
      }),
  );

  try {
    const responsePromise = GET(
      makeRequest("https://slow-dns.example.com"),
    );

    await vi.advanceTimersByTimeAsync(4_000);

    const response = await responsePromise;

    expect(response.status).toBe(422);
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
    expect(mocks.httpsRequest).not.toHaveBeenCalled();
    expect(mocks.httpRequest).not.toHaveBeenCalled();

    // Simulate DNS resolving after the endpoint has timed out.
    resolveLookup([
      {
        address: "93.184.216.34",
        family: 4,
      },
    ]);

    await Promise.resolve();

    expect(mocks.httpsRequest).not.toHaveBeenCalled();
    expect(mocks.httpRequest).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
    });

    it.each([
      "https://example.com:8443",
      "http://example.com:8080",
      "https://example.com:3000",
    ])("rejects URLs using non-standard ports: %s", async (url) => {
      const response = await GET(makeRequest(url));

      expect(response.status).toBe(400);
      expect(mocks.lookup).not.toHaveBeenCalled();
      expect(mocks.httpRequest).not.toHaveBeenCalled();
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });

    it("rejects invalid URLs", async () => {
      const response = await GET(makeRequest("not-a-valid-url"));

      expect(response.status).toBe(400);
    });

    it.each([
      "file:///etc/passwd",
      "ftp://example.com/file",
      "javascript:alert(1)",
    ])("rejects unsupported protocols: %s", async (url) => {
      const response = await GET(makeRequest(url));

      expect(response.status).toBe(400);
    });

    it("rejects URLs containing credentials", async () => {
      const response = await GET(
        makeRequest("https://user:password@example.com"),
      );

      expect(response.status).toBe(400);
      expect(mocks.lookup).not.toHaveBeenCalled();
    });

    it("rejects literal loopback addresses", async () => {
      const response = await GET(
        makeRequest("http://127.0.0.1/internal"),
      );

      expect(response.status).toBe(422);
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
      expect(mocks.httpRequest).not.toHaveBeenCalled();
    });

    it("rejects literal private IPv4 addresses", async () => {
      const response = await GET(
        makeRequest("http://192.168.1.10"),
      );

      expect(response.status).toBe(422);
      expect(mocks.httpRequest).not.toHaveBeenCalled();
    });

    it("rejects hostnames resolving to private addresses", async () => {
      mocks.lookup.mockResolvedValue([
        {
          address: "93.184.216.34",
          family: 4,
        },
        {
          address: "10.0.0.1",
          family: 4,
        },
      ]);

      const response = await GET(makeRequest("https://example.com"));

      expect(response.status).toBe(422);
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });

    it("rejects hostnames resolving to loopback addresses", async () => {
      mocks.lookup.mockResolvedValue([
        {
          address: "127.0.0.1",
          family: 4,
        },
      ]);

      const response = await GET(makeRequest("https://example.com"));

      expect(response.status).toBe(422);
      expect(mocks.httpsRequest).not.toHaveBeenCalled();
    });
  });

  describe("external webpage retrieval", () => {
    it("rejects non-HTML responses", async () => {
      mockNetworkResponse({
        contentType: "application/json",
        body: '{"message":"not HTML"}',
      });

      const response = await GET(
        makeRequest("https://example.com/data"),
      );

      expect(response.status).toBe(422);
    });


it("retrieves HTML over HTTP", async () => {
  mockNetworkResponse(
    {
      body: "<html><title>HTTP Example</title></html>",
    },
    "http:",
  );

  const response = await GET(
    makeRequest("http://example.com"),
  );

  expect(response.status).toBe(200);
  expect(mocks.httpRequest).toHaveBeenCalledTimes(1);
  expect(mocks.httpsRequest).not.toHaveBeenCalled();
});

it.each([
  "https://example.com:8443",
  "http://example.com:8080",
])("rejects redirects using non-standard ports: %s", async (location) => {
  mockNetworkResponse({
    statusCode: 302,
    location,
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
  expect(mocks.lookup).toHaveBeenCalledTimes(1);
  expect(mocks.httpsRequest).toHaveBeenCalledTimes(1);
  expect(mocks.httpRequest).not.toHaveBeenCalled();
});

it("returns 422 and destroys the request when the request times out", async () => {
  const request = mockNetworkResponse({
    emitTimeout: true,
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
  expect(request.destroy).toHaveBeenCalled();
});

it("returns 422 when the network request emits an error", async () => {
  const request = mockNetworkResponse({
    emitRequestError: true,
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
  expect(request.destroy).not.toHaveBeenCalled();
});

it("returns 422 when the response stream emits an error", async () => {
  mockNetworkResponse({
    emitResponseError: true,
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
});

it("rejects a response that is aborted before completion", async () => {
  mockNetworkResponse({
    emitResponseAborted: true,
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
});

it("rejects a response whose Content-Length exceeds the limit", async () => {
  const request = mockNetworkResponse({
    contentLength: String(5 * 1024 * 1024 + 1),
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
  expect(request.destroy).toHaveBeenCalled();
});

it("rejects a streamed response that exceeds the size limit", async () => {
  const request = mockNetworkResponse({
    body: Buffer.alloc(5 * 1024 * 1024 + 1),
  });

  const response = await GET(
    makeRequest("https://example.com"),
  );

  expect(response.status).toBe(422);
  expect(request.destroy).toHaveBeenCalled();
});


    it("rejects redirects to private addresses", async () => {
      mockNetworkResponse({
        statusCode: 302,
        location: "http://127.0.0.1/internal",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(422);
      expect(mocks.lookup).toHaveBeenCalled();
    });

    it("rejects redirects to private hostnames", async () => {
      mocks.lookup
        .mockResolvedValueOnce([
          { address: "93.184.216.34", family: 4 },
        ])
        .mockResolvedValueOnce([
          { address: "10.0.0.5", family: 4 },
        ]);

      mockNetworkResponse({
        statusCode: 302,
        location: "https://internal.example.com",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(422);
      expect(mocks.lookup).toHaveBeenCalledTimes(2);
    });

    it("rejects redirects to unsupported protocols", async () => {
      mockNetworkResponse({
        statusCode: 302,
        location: "file:///etc/passwd",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(422);
    });

    it("uses the validated DNS address for the network request", async () => {
      const request = mockNetworkResponse({
        body: "<html><title>Example</title></html>",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      expect(response.status).toBe(200);
      expect(mocks.lookup).toHaveBeenCalledWith(
        "example.com",
        expect.objectContaining({
          family: 0,
          all: true,
        }),
      );

      expect(request).toBeDefined();
      expect(mocks.currentRequestOptions).not.toBeNull();
      expect(mocks.currentRequestOptions?.lookup).toEqual(expect.any(Function));
    });

    it("supports a hostname resolving to a public IPv6 address", async () => {
      mocks.lookup.mockResolvedValue([
        { address: "2606:4700:4700::1111", family: 6 },
      ]);

      mockNetworkResponse(
        {
          body: "<html><title>IPv6 Example</title></html>",
        },
        "https:",
      );

      const response = await GET(makeRequest("https://example.com"));

      expect(response.status).toBe(200);
      expect(mocks.httpsRequest).toHaveBeenCalledTimes(1);
      expect(mocks.currentRequestOptions?.lookup).toEqual(expect.any(Function));
    });
  });

  describe("metadata extraction", () => {
    it("extracts Open Graph metadata", async () => {
      mockNetworkResponse({
        body: `
          <html>
            <head>
              <meta property="og:title" content="Justdy Learning">
              <meta property="og:description" content="Learning together">
              <meta property="og:image" content="https://example.com/image.jpg">
            </head>
          </html>
        `,
      });

      const response = await GET(
        makeRequest("https://example.com/article"),
      );

      expect(response.status).toBe(200);

      const data = await response.json();

      expect(data).toMatchObject({
        url: "https://example.com/article",
        title: "Justdy Learning",
        description: "Learning together",
        image: "https://example.com/image.jpg",
        domain: "example.com",
      });
    });

    describe("malformed HTML entities", () => {
  it("does not fail when metadata contains invalid numeric entities", async () => {
    mockNetworkResponse({
      body: `
        <html>
          <head>
            <meta property="og:title" content="Example &#99999999; title">
            <meta property="og:description" content="Test &#xD800; description">
          </head>
        </html>
      `,
    });

    const response = await GET(
      makeRequest("https://example.com"),
    );

    expect(response.status).toBe(200);

    const data = await response.json();

    expect(data.title).toContain("\uFFFD");
    expect(data.description).toContain("\uFFFD");
  });
});


it.each([
  "http://127.0.0.1/image.jpg",
  "http://10.0.0.1/image.jpg",
  "http://192.168.1.10/image.jpg",
  "http://169.254.1.1/image.jpg",
  "http://localhost/image.jpg",
  "http://subdomain.localhost/image.jpg",
  "http://printer.local/image.jpg",
  "http://service.internal/image.jpg",
  "http://router.home.arpa/image.jpg",
  "http://intranet/image.jpg",
  "http://[::1]/image.jpg",
  "http://[::ffff:127.0.0.1]/image.jpg",
  "https://user:password@example.com/image.jpg",
  "file:///etc/passwd",
  "data:image/png;base64,AAAA",
])("rejects unsafe preview image URL: %s", async (imageUrl) => {
  mockNetworkResponse({
    body: `
      <html>
        <head>
          <meta property="og:image" content="${imageUrl}">
        </head>
      </html>
    `,
  });

  const response = await GET(makeRequest("https://example.com"));
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.image).toBeNull();
});

it("rejects preview image URLs longer than the configured limit", async () => {
  const longImageUrl = `https://example.com/${"a".repeat(2_100)}.jpg`;

  mockNetworkResponse({
    body: `
      <html>
        <head>
          <meta property="og:image" content="${longImageUrl}">
        </head>
      </html>
    `,
  });

  const response = await GET(makeRequest("https://example.com"));
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.image).toBeNull();
});

it("continues accepting public CDN image URLs", async () => {
  mockNetworkResponse({
    body: `
      <html>
        <head>
          <meta
            property="og:image"
            content="https://images.example-cdn.com/previews/article.jpg"
          >
        </head>
      </html>
    `,
  });

  const response = await GET(makeRequest("https://example.com"));
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.image).toBe(
    "https://images.example-cdn.com/previews/article.jpg",
  );
});


it("limits excessively long titles to 200 characters", async () => {
  const longTitle = "T".repeat(300);

  mockNetworkResponse({
    body: `
      <html>
        <head>
          <meta property="og:title" content="${longTitle}">
        </head>
      </html>
    `,
  });

  const response = await GET(makeRequest("https://example.com"));
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.title).toHaveLength(200);
  expect(data.title).toBe("T".repeat(200));
});

it("limits excessively long descriptions to 500 characters", async () => {
  const longDescription = "D".repeat(700);

  mockNetworkResponse({
    body: `
      <html>
        <head>
          <meta
            property="og:description"
            content="${longDescription}"
          >
        </head>
      </html>
    `,
  });

  const response = await GET(makeRequest("https://example.com"));
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.description).toHaveLength(500);
  expect(data.description).toBe("D".repeat(500));
});

it("normalizes whitespace in metadata", async () => {
  mockNetworkResponse({
    body: `
      <html>
        <head>
          <meta
            property="og:title"
            content="  Justdy   Learning
            Community  "
          >
        </head>
      </html>
    `,
  });

  const response = await GET(makeRequest("https://example.com"));
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.title).toBe("Justdy Learning Community");
});

    it("normalizes relative preview image URLs", async () => {
      mockNetworkResponse({
        body: `
          <html>
            <head>
              <meta property="og:image" content="/images/preview.jpg">
            </head>
          </html>
        `,
      });

      const response = await GET(
        makeRequest("https://example.com/article/page"),
      );

      const data = await response.json();

      expect(data.image).toBe(
        "https://example.com/images/preview.jpg",
      );
    });

    it("returns null when no preview image is available", async () => {
      mockNetworkResponse({
        body: "<html><title>Example</title></html>",
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      const data = await response.json();

      expect(data.image).toBeNull();
    });

    it("does not return unsupported image protocols", async () => {
      mockNetworkResponse({
        body: `
          <html>
            <head>
              <meta property="og:image" content="javascript:alert(1)">
            </head>
          </html>
        `,
      });

      const response = await GET(
        makeRequest("https://example.com"),
      );

      const data = await response.json();

      expect(data.image).toBeNull();
    });
  });
});
