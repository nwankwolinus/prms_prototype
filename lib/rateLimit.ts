import { isIP } from "node:net";

export const RATE_LIMIT_POLICIES = {
  authenticatedApi: { limit: 120, window: "1 m" },
  generalApi: { limit: 300, window: "1 m" },
} as const;

export type RateLimitPolicy = keyof typeof RATE_LIMIT_POLICIES;

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

export type RateLimitCheck = (
  policy: RateLimitPolicy,
  identifier: string
) => Promise<RateLimitResult>;

export interface ClientIpOptions {
  production: boolean;
  netlify: boolean;
}

export function validIp(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) {
    return null;
  }
  if (value.includes(",") || value.includes("%") || isIP(value) === 0) return null;
  return value;
}

export function getClientIp(
  request: Pick<Request, "headers">,
  options: ClientIpOptions
): string | null {
  if (options.netlify) {
    return validIp(request.headers.get("x-nf-client-connection-ip"));
  }
  if (options.production) return null;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded !== null) return validIp(forwarded);
  return "127.0.0.1";
}

export function isNetlifyRuntime(
  environment: Record<string, string | undefined> = process.env
): boolean {
  return getNetlifyRuntimeSignal(environment) !== null;
}

type NetlifyRuntimeSignal = "PRMS_NETLIFY_RUNTIME" | "NETLIFY" | "SITE_ID/SITE_NAME/URL";

function getNetlifyRuntimeSignal(
  environment: Record<string, string | undefined>
): NetlifyRuntimeSignal | null {
  if (environment.PRMS_NETLIFY_RUNTIME === "true") return "PRMS_NETLIFY_RUNTIME";
  if (environment.NETLIFY === "true") return "NETLIFY";
  return Boolean(
    environment.SITE_ID?.trim() && environment.SITE_NAME?.trim() && environment.URL?.trim()
  ) ? "SITE_ID/SITE_NAME/URL" : null;
}

/** Reads the platform-trusted address and logs only safe runtime metadata when it is missing. */
export function getTrustedClientIp(request: Pick<Request, "headers">): string | null {
  const production = process.env.NODE_ENV === "production";
  const netlifyDetected = isNetlifyRuntime();
  const netlifySignal = getNetlifyRuntimeSignal(process.env);
  const ip = getClientIp(request, { production, netlify: netlifyDetected });
  if (ip) return ip;

  const expectedHeader = netlifyDetected
    ? "x-nf-client-connection-ip"
    : production
      ? "none (x-forwarded-for is untrusted outside Netlify production)"
      : "x-forwarded-for (development only)";
  console.error("[rate-limit] trusted client IP unavailable", {
    expectedHeader,
    netlifyDetected,
    netlifySignal,
    signalPresence: {
      PRMS_NETLIFY_RUNTIME: process.env.PRMS_NETLIFY_RUNTIME === "true",
      NETLIFY: process.env.NETLIFY === "true",
      SITE_ID: Boolean(process.env.SITE_ID?.trim()),
      SITE_NAME: Boolean(process.env.SITE_NAME?.trim()),
      URL: Boolean(process.env.URL?.trim()),
    },
  });
  return null;
}

export function getRateLimitHeaders(
  result: Pick<RateLimitResult, "limit" | "remaining" | "reset">,
  now = Date.now()
): Headers {
  const retryAfter = Math.max(0, Math.ceil((result.reset - now) / 1000));
  return new Headers({
    "Retry-After": String(retryAfter),
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
    "X-RateLimit-Reset": String(result.reset),
  });
}
