import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import { NextRequest, NextResponse } from "next/server";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import arcjet, { detectBot, fixedWindow } from "@arcjet/next";

export const runtime = "nodejs";

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 8_000;
const DNS_TIMEOUT_MS = 4_000;
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_IMAGE_URL_LENGTH = 2_048;


/*
 * One Arcjet client for this endpoint.
 *
 * Both rules are evaluated through a single protect() call.
 * Rate limiting is per client IP.
 */
const linkPreviewProtection = arcjet({
  key: process.env.ARCJET_KEY!,
  rules: [
    fixedWindow({
      mode: "LIVE",
      characteristics: ["ip.src"],
      window: "60s",
      max: 20,
    }),
    detectBot({
      mode: "LIVE",
      allow: [
        "CATEGORY:SEARCH_ENGINE",
        "CATEGORY:MONITOR",
        "CATEGORY:PREVIEW",
        "STRIPE_WEBHOOK",
      ],
    }),
  ],
});

type PreviewMetadata = {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  domain: string;
};

type ResolvedAddress = {
  address: string;
  family: 4 | 6;
};

function stripIPv6Brackets(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "");
}

/**
 * Accept only addresses that ipaddr.js classifies as ordinary unicast.
 * This deliberately rejects special-purpose exceptions (including addresses
 * that may be globally reachable but are classified as reserved).
 */
function isPublicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.process(address);
    return parsed.range() === "unicast";
  } catch {
    return false;
  }
}

function getAddressFamily(address: string): 4 | 6 | null {
  const family = isIP(address);
  return family === 4 || family === 6 ? family : null;
}

async function resolvePublicAddress(hostnameInput: string): Promise<ResolvedAddress> {
  const hostname = stripIPv6Brackets(hostnameInput);
  const literalFamily = getAddressFamily(hostname);

  if (literalFamily !== null) {
    if (!isPublicAddress(hostname)) {
      throw new Error("This address is not publicly accessible.");
    }

    return { address: hostname, family: literalFamily };
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    const records = await Promise.race([
      lookup(hostname, {
        family: 0,
        all: true,
        verbatim: true,
      }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          reject(new Error("DNS resolution timed out."));
        }, DNS_TIMEOUT_MS);
      }),
    ]);

    if (
      !Array.isArray(records) ||
      records.length === 0 ||
      records.some(
        (record) =>
          !record ||
          !getAddressFamily(record.address) ||
          !isPublicAddress(record.address),
      )
    ) {
      throw new Error("The website resolves to an unsafe network address.");
    }

    const selected = records[0];
    const family = getAddressFamily(selected.address);

    if (family === null) {
      throw new Error("The website returned an invalid network address.");
    }

    return { address: selected.address, family };
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function decodeHtml(value: string): string {
  function decodeNumericEntity(code: string, radix: number): string {
    const codePoint = Number.parseInt(code, radix);

    if (
      !Number.isFinite(codePoint) ||
      codePoint <= 0 ||
      codePoint > 0x10ffff ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)
    ) {
      return "\uFFFD";
    }

    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return "\uFFFD";
    }
  }

  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) =>
      decodeNumericEntity(code, 10),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      decodeNumericEntity(code, 16),
    )
    .trim();
}

function limitMetadata(
  value: string | null,
  maxLength: number,
): string | null {
  if (!value) return null;

  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

function getMetaContent(html: string, names: string[]): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];

  for (const tag of tags) {
    const attributes: Record<string, string> = {};
    const attributePattern =
      /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;

    let match: RegExpExecArray | null;

    while ((match = attributePattern.exec(tag)) !== null) {
      attributes[match[1].toLowerCase()] =
        match[2] ?? match[3] ?? match[4] ?? "";
    }

    const key = (attributes.property ?? attributes.name ?? "").toLowerCase();

    if (names.includes(key) && attributes.content) {
      return decodeHtml(attributes.content);
    }
  }

  return null;
}

function getTitle(html: string): string | null {
  const metadataTitle = getMetaContent(html, ["og:title", "twitter:title"]);

  if (metadataTitle) return metadataTitle;

  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeHtml(match[1].replace(/<[^>]*>/g, "")) : null;
}

function getDescription(html: string): string | null {
  return getMetaContent(html, [
    "og:description",
    "twitter:description",
    "description",
  ]);
}

function normalizeImageUrl(image: string | null, pageUrl: URL): string | null {
  if (!image || image.length > MAX_IMAGE_URL_LENGTH) return null;

  try {
    const parsed = new URL(image, pageUrl);

    if (
      (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }

    const hostname = stripIPv6Brackets(parsed.hostname)
      .toLowerCase()
      .replace(/\.$/, "");

    if (!hostname) return null;

    const family = getAddressFamily(hostname);

    // Reject literal IPs unless ipaddr.js classifies them as ordinary unicast.
    if (family !== null && !isPublicAddress(hostname)) return null;

    // Reject local-only and single-label hostnames.
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".home.arpa") ||
      !hostname.includes(".")
    ) {
      return null;
    }

    const normalizedUrl = parsed.toString();
    return normalizedUrl.length <= MAX_IMAGE_URL_LENGTH
      ? normalizedUrl
      : null;
  } catch {
    return null;
  }
}

function fetchHtml(
  url: URL,
  resolved: ResolvedAddress,
): Promise<{
  statusCode: number;
  headers: IncomingMessage["headers"];
  body: string;
  location?: string;
}> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const port = url.port
      ? Number(url.port)
      : url.protocol === "https:"
        ? 443
        : 80;

    const hostname = stripIPv6Brackets(url.hostname);
    let settled = false;

    const settleResolve = (value: {
      statusCode: number;
      headers: IncomingMessage["headers"];
      body: string;
      location?: string;
    }) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const settleReject = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    const pinnedLookup = ((
      _lookupHostname: string,
      options: { all?: boolean } | number | undefined,
      callback: (...args: unknown[]) => void,
    ) => {
      if (options && typeof options === "object" && options.all) {
        callback(null, [
          {
            address: resolved.address,
            family: resolved.family,
          },
        ]);
        return;
      }

      callback(null, resolved.address, resolved.family);
    }) as unknown as LookupFunction;

    const request = transport.request(
      {
        protocol: url.protocol,
        hostname,
        port,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: {
          "User-Agent": "JustdyLinkPreview/1.0",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
          Connection: "close",
        },
        timeout: REQUEST_TIMEOUT_MS,
        lookup: pinnedLookup,
        ...(url.protocol === "https:" && isIP(hostname) === 0
          ? { servername: hostname }
          : {}),
      },
      (response) => {
        const statusCode = response.statusCode ?? 0;
        const location = response.headers.location;
        const contentType = response.headers["content-type"] ?? "";

        if (statusCode >= 300 && statusCode < 400 && location) {
          response.resume();
          settleResolve({
            statusCode,
            headers: response.headers,
            body: "",
            location,
          });
          return;
        }

        if (
          statusCode < 200 ||
          statusCode >= 300 ||
          !contentType.toLowerCase().includes("text/html")
        ) {
          response.resume();
          settleResolve({
            statusCode,
            headers: response.headers,
            body: "",
          });
          return;
        }

        const contentLength = Number(response.headers["content-length"]);

        if (
          Number.isFinite(contentLength) &&
          contentLength > MAX_RESPONSE_BYTES
        ) {
          response.resume();
          request.destroy();
          settleReject(new Error("The webpage is too large."));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        response.on("data", (chunk: Buffer | string) => {
          if (settled) return;

          const buffer = Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk);

          totalBytes += buffer.length;

          if (totalBytes > MAX_RESPONSE_BYTES) {
            request.destroy();
            settleReject(new Error("The webpage is too large."));
            return;
          }

          chunks.push(buffer);
        });

        response.on("end", () => {
          settleResolve({
            statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });

        response.on("aborted", () => {
          settleReject(new Error("The webpage response was aborted."));
        });

        response.on("close", () => {
          if (!response.complete) {
            settleReject(new Error("The webpage response closed prematurely."));
          }
        });

        response.on("error", () => {
          settleReject(new Error("The webpage response could not be read."));
        });
      },
    );

    request.on("timeout", () => {
      request.destroy();
      settleReject(new Error("The webpage request timed out."));
    });

    request.on("error", () => {
      settleReject(new Error("The webpage request failed."));
    });

    request.end();
  });
}

async function retrieveHtml(
  initialUrl: URL,
): Promise<{ finalUrl: URL; html: string }> {
  let currentUrl = initialUrl;

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    if (
      (currentUrl.protocol !== "https:" && currentUrl.protocol !== "http:") ||
      currentUrl.username ||
      currentUrl.password ||
      currentUrl.port !== ""
    ) {
      throw new Error("This URL is not supported.");
    }

    const resolved = await resolvePublicAddress(currentUrl.hostname);
    const response = await fetchHtml(currentUrl, resolved);

    if (response.location) {
      if (redirect === MAX_REDIRECTS) {
        throw new Error("The website redirected too many times.");
      }

      currentUrl = new URL(response.location, currentUrl);
      continue;
    }

    if (!response.body) {
      throw new Error("The website did not return a readable HTML page.");
    }

    return {
      finalUrl: currentUrl,
      html: response.body,
    };
  }

  throw new Error("Unable to retrieve the webpage.");
}

async function checkLinkPreviewProtection(
  request: NextRequest,
): Promise<NextResponse | null> {
  // Preserve the existing behavior outside production.
  if (process.env.NODE_ENV !== "production") {
  return null;
}

  try {
    const decision = await linkPreviewProtection.protect(request);

    // Do not allow expensive external requests if Arcjet fails.
    if (decision.isErrored()) {
      console.error(
        "[Social link preview security]: Arcjet evaluation failed",
      );

      return NextResponse.json(
        { error: "Security verification is temporarily unavailable." },
        {
          status: 503,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": "30",
          },
        },
      );
    }

    if (decision.isDenied()) {
      const rateLimited = decision.reason.isRateLimit();

      return NextResponse.json(
        {
          error: rateLimited
            ? "Too many link preview requests. Please try again later."
            : "This request cannot be processed.",
        },
        {
          status: rateLimited ? 429 : 403,
          headers: {
            "Cache-Control": "no-store",
            ...(rateLimited ? { "Retry-After": "60" } : {}),
          },
        },
      );
    }

    return null;
  } catch {
    console.error(
      "[Social link preview security]: Arcjet request failed",
    );

    return NextResponse.json(
      { error: "Security verification is temporarily unavailable." },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": "30",
        },
      },
    );
  }
}

export async function GET(request: NextRequest) {
  const protectionResponse =
    await checkLinkPreviewProtection(request);

  if (protectionResponse) {
    return protectionResponse;
  }

  const rawUrl = request.nextUrl.searchParams.get("url");

  if (!rawUrl || rawUrl.length > 2_048) {
    return NextResponse.json(
      { error: "Please provide a valid webpage URL." },
      { status: 400 },
    );
  }

  let url: URL;

  try {
    url = new URL(rawUrl);
  } catch {
    return NextResponse.json(
      { error: "Please provide a valid webpage URL." },
      { status: 400 },
    );
  }

  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.port !== ""
  ) {
    return NextResponse.json(
      { error: "Only public HTTP and HTTPS webpages are supported." },
      { status: 400 },
    );
  }

  try {
    const { finalUrl, html } = await retrieveHtml(url);

    const title = limitMetadata(getTitle(html), MAX_TITLE_LENGTH);
    const description = limitMetadata(
      getDescription(html),
      MAX_DESCRIPTION_LENGTH,
    );
    const image =
      getMetaContent(html, ["og:image", "twitter:image"]) ??
      getMetaContent(html, ["og:image:url"]);

    const metadata: PreviewMetadata = {
      url: finalUrl.toString(),
      title,
      description,
      image: normalizeImageUrl(image, finalUrl),
      domain: stripIPv6Brackets(finalUrl.hostname).replace(/^www\./i, ""),
    };

    return NextResponse.json(metadata, {
      headers: {
        "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
      },
    });
  } catch {
    // Do not log the supplied URL or raw network error, which may contain secrets.
    console.error("[Social link preview error]: request failed");

    return NextResponse.json(
      { error: "We couldn't retrieve a preview for this link." },
      { status: 422 },
    );
  }
}
