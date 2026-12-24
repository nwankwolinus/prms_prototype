import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { extractTokenFromCookie, verifyToken } from "@/lib/jwt";
import { MongoRateLimitStore, RateLimitStorageUnavailableError } from "@/lib/mongoRateLimitStore";
import { getClientIp, getRateLimitHeaders, type RateLimitCheck, type RateLimitResult } from "@/lib/rateLimit";

export type ApiRouteHandler<Arguments extends unknown[] = []> = (
  request: NextRequest,
  ...arguments_: Arguments
) => Promise<NextResponse>;

export interface ApiRateLimitDependencies {
  rateLimit: RateLimitCheck;
  getClientIp: (request: NextRequest) => string | null;
  getVerifiedUserId: (request: NextRequest) => Promise<string | null>;
}

const RATE_LIMIT_WINDOWS_MS = { authenticatedApi: 60_000, generalApi: 60_000 } as const;
let storePromise: Promise<MongoRateLimitStore> | null = null;

export function createMongoRateLimitCheck(store: MongoRateLimitStore): RateLimitCheck {
  return (policy, identifier) => {
    const key = `${policy}:${createHash("sha256").update(`${policy}\0${identifier}`).digest("hex")}`;
    const limit = policy === "authenticatedApi" ? 120 : 300;
    return store.consume(key, limit, RATE_LIMIT_WINDOWS_MS[policy]);
  };
}

function unavailableResponse(): NextResponse {
  console.error("[api-rate-limit] MongoDB store unavailable");
  return NextResponse.json(
    { success: false, message: "Rate-limit enforcement is unavailable.", data: null },
    { status: 503 }
  );
}

function limitedResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    { success: false, message: "Too many requests. Please try again later.", data: null },
    { status: 429, headers: getRateLimitHeaders(result) }
  );
}

async function getConnectedStore(): Promise<MongoRateLimitStore> {
  if (!storePromise) {
    storePromise = connectToDatabase().then((mongoose) => {
      if (!mongoose.connection.db) throw new RateLimitStorageUnavailableError();
      return new MongoRateLimitStore(mongoose.connection.db);
    }).catch((error: unknown) => {
      storePromise = null;
      throw error;
    });
  }
  return storePromise;
}

function defaultRateLimit(policy: "authenticatedApi" | "generalApi", identifier: string): Promise<RateLimitResult> {
  return getConnectedStore().then((store) => createMongoRateLimitCheck(store)(policy, identifier));
}

const defaults: ApiRateLimitDependencies = {
  rateLimit: defaultRateLimit,
  getClientIp: (request) => getClientIp(request, {
    production: process.env.NODE_ENV === "production",
    netlify: process.env.NETLIFY === "true" || Boolean(process.env.SITE_ID && process.env.SITE_NAME && process.env.URL),
  }),
  getVerifiedUserId: async (request) => {
    const token = extractTokenFromCookie(request.headers.get("cookie"));
    if (!token) return null;
    const verification = await verifyToken(token);
    return verification.valid ? verification.payload.userId : null;
  },
};

let testOverrides: Partial<ApiRateLimitDependencies> | null = null;

export function setApiRateLimitTestOverrides(overrides: Partial<ApiRateLimitDependencies> | null): void {
  if (process.env.NODE_ENV === "production") throw new Error("API rate-limit test overrides are forbidden in production.");
  testOverrides = overrides;
}

export async function enforceApiRateLimit(
  request: NextRequest,
  overrides: Partial<ApiRateLimitDependencies> = {}
): Promise<NextResponse | null> {
  const dependencies = { ...defaults, ...testOverrides, ...overrides };
  const ip = dependencies.getClientIp(request);
  if (!ip) return unavailableResponse();

  let userId: string | null;
  try {
    userId = await dependencies.getVerifiedUserId(request);
  } catch {
    return unavailableResponse();
  }

  try {
    const general = await dependencies.rateLimit("generalApi", ip);
    const authenticated = userId
      ? await dependencies.rateLimit("authenticatedApi", userId)
      : null;
    if (!general.success) return limitedResponse(general);
    if (authenticated && !authenticated.success) return limitedResponse(authenticated);
    return null;
  } catch {
    return unavailableResponse();
  }
}

/** Enforces the shared IP and verified-user limits before invoking a Route Handler. */
export function withApiRateLimit<Arguments extends unknown[] = []>(
  handler: ApiRouteHandler<Arguments>
): ApiRouteHandler<Arguments> {
  return async (request: NextRequest, ...arguments_: Arguments) => {
    const blocked = await enforceApiRateLimit(request);
    if (blocked) return blocked;
    return handler(request, ...arguments_);
  };
}
