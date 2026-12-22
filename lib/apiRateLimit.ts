import { NextRequest, NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demoMode";
import {
  extractTokenFromCookie,
  type TokenVerificationResult,
  verifyToken,
} from "@/lib/jwt";
import {
  RateLimitConfigurationError,
  type RateLimitDiagnosticCode,
  RateLimitStorageUnavailableError,
} from "@/lib/mongoRateLimitStore";
import {
  checkRateLimit,
  getClientIp,
  getRateLimitHeaders,
  isDemoResetLocked,
  isNetlifyRuntime,
  type RateLimitCheck,
  type RateLimitPolicy,
  type RateLimitResult,
} from "@/lib/rateLimit";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Rate-limit policy category applied at a Route Handler boundary. */
export type ApiRateLimitCategory = "login" | "demoLogin" | "public" | "protected";

export type ApiRouteHandler<Arguments extends unknown[] = []> = (
  request: NextRequest,
  ...arguments_: Arguments
) => Promise<NextResponse>;

export interface ApiGuardDependencies {
  rateLimit: RateLimitCheck;
  getClientIp: (request: NextRequest) => string | null;
  extractTokenFromCookie: typeof extractTokenFromCookie;
  verifyToken: typeof verifyToken;
  demoResetLocked: () => Promise<boolean>;
}

let testOverrides: Partial<ApiGuardDependencies> | null = null;

function isDemoStateChangingRequest(request: NextRequest): boolean {
  return isDemoMode() && STATE_CHANGING_METHODS.has(request.method);
}

function runtimeEnvironment(): "netlify" | "other" {
  return isNetlifyRuntime() ? "netlify" : "other";
}

function serviceUnavailableResponse(code: RateLimitDiagnosticCode): NextResponse {
  return NextResponse.json(
    {
      success: false,
      message: "Rate-limit enforcement is unavailable.",
      code,
      data: null,
    },
    { status: 503 }
  );
}

function clientIpUnavailableResponse(policy: RateLimitPolicy): NextResponse {
  console.error("[rate-limit] trusted client IP unavailable", {
    policy,
    code: "CLIENT_IP_UNAVAILABLE",
    runtime: runtimeEnvironment(),
  });
  return serviceUnavailableResponse("CLIENT_IP_UNAVAILABLE");
}

function rateLimitedResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    { success: false, message: "Too many requests. Please try again later.", data: null },
    { status: 429, headers: getRateLimitHeaders(result) }
  );
}

function handleRateLimitError(
  policy: RateLimitPolicy,
  error: unknown
): NextResponse {
  const configurationError = error instanceof RateLimitConfigurationError;
  const storageUnavailable = error instanceof RateLimitStorageUnavailableError;
  const code: RateLimitDiagnosticCode | undefined = configurationError
    ? "RATE_LIMIT_CONFIGURATION_ERROR"
    : storageUnavailable
      ? "RATE_LIMIT_STORE_UNAVAILABLE"
      : undefined;

  console.error(
    configurationError
      ? "[rate-limit] configuration error"
      : storageUnavailable
        ? "[rate-limit] storage unavailable"
        : "[rate-limit] internal enforcement error",
    {
      policy,
      code,
      errorName: error instanceof Error ? error.name : "UnknownError",
      causeName:
        error instanceof RateLimitConfigurationError ||
        error instanceof RateLimitStorageUnavailableError
          ? error.causeName
          : undefined,
      runtime: runtimeEnvironment(),
    }
  );
  if (code) return serviceUnavailableResponse(code);
  return NextResponse.json(
    { success: false, message: "Rate-limit enforcement failed.", data: null },
    { status: 500 }
  );
}

/**
 * Registers dependency overrides for unit tests outside production.
 * Throws and has no effect if NODE_ENV is "production".
 */
export function setApiRateLimitTestOverrides(
  overrides: Partial<ApiGuardDependencies> | null
): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("API rate-limit test overrides are forbidden in production.");
  }
  testOverrides = overrides;
}

/**
 * Creates a fail-closed API rate-limit guard bound to the supplied dependencies.
 * Uses platform environment detection (never raw request headers alone) to determine
 * whether Netlify's `x-nf-client-connection-ip` provenance applies in production.
 */
export function createApiGuard(
  overrides: Partial<ApiGuardDependencies> = {}
): (request: NextRequest, category: ApiRateLimitCategory) => Promise<NextResponse | null> {
  const dependencies: ApiGuardDependencies = {
    rateLimit: checkRateLimit,
    getClientIp: (request) =>
      getClientIp(request, {
        production: process.env.NODE_ENV === "production",
        netlify: isNetlifyRuntime(),
      }),
    extractTokenFromCookie,
    verifyToken,
    demoResetLocked: () => isDemoResetLocked(),
    ...overrides,
  };

  async function enforceLimit(
    policy: RateLimitPolicy,
    identifier: string
  ): Promise<NextResponse | null> {
    let result: RateLimitResult;
    try {
      result = await dependencies.rateLimit(policy, identifier);
    } catch (error) {
      return handleRateLimitError(policy, error);
    }
    return result.success ? null : rateLimitedResponse(result);
  }

  return async function guardApiRequest(
    request: NextRequest,
    category: ApiRateLimitCategory
  ): Promise<NextResponse | null> {
    const demoMutation = isDemoStateChangingRequest(request);
    const clientIp = dependencies.getClientIp(request);
    if (!clientIp) {
      const policy: RateLimitPolicy = demoMutation
        ? "demoMutation"
        : category === "demoLogin"
          ? "demoLogin"
          : category === "login"
            ? "login"
            : "generalApi";
      return clientIpUnavailableResponse(policy);
    }

    let verification: TokenVerificationResult | null = null;
    if (demoMutation || category === "protected") {
      const token = dependencies.extractTokenFromCookie(request.headers.get("cookie"));
      if (token) verification = await dependencies.verifyToken(token);
    }

    if (demoMutation) {
      try {
        if (await dependencies.demoResetLocked()) {
          return NextResponse.json(
            {
              success: false,
              message: "Demo reset is in progress. Try again shortly.",
              data: null,
            },
            { status: 503 }
          );
        }
      } catch (error) {
        return handleRateLimitError("demoMutation", error);
      }

      const actorId = verification?.valid ? verification.payload.userId : "anonymous";
      const demoMutationLimited = await enforceLimit(
        "demoMutation",
        `${actorId}:${clientIp}`
      );
      if (demoMutationLimited) return demoMutationLimited;
    }

    if (category === "login" || category === "demoLogin") {
      const authLimited = await enforceLimit(category, clientIp);
      if (authLimited) return authLimited;
    }

    if (category === "protected" && verification?.valid) {
      const userLimited = await enforceLimit(
        "authenticatedApi",
        verification.payload.userId
      );
      if (userLimited) return userLimited;
    }

    return enforceLimit("generalApi", clientIp);
  };
}

const defaultApiGuard = createApiGuard();

function resolveApiGuard() {
  if (process.env.NODE_ENV !== "production" && testOverrides) {
    return createApiGuard(testOverrides);
  }
  return defaultApiGuard;
}

/** Wraps a Next.js Route Handler with shared server-side rate-limit enforcement. */
export function withApiRateLimit<Arguments extends unknown[] = []>(
  handler: ApiRouteHandler<Arguments>,
  category: ApiRateLimitCategory
): ApiRouteHandler<Arguments> {
  return async (request: NextRequest, ...arguments_: Arguments) => {
    const blocked = await resolveApiGuard()(request, category);
    if (blocked) return blocked;
    return handler(request, ...arguments_);
  };
}

/** Wraps an authenticated PRMS Route Handler (`authenticatedApi` + `generalApi` + demo mutation policies). */
export function withProtectedApiRateLimit<Arguments extends unknown[] = []>(
  handler: ApiRouteHandler<Arguments>
): ApiRouteHandler<Arguments> {
  return withApiRateLimit(handler, "protected");
}

/** Wraps a public auth Route Handler (`login`, `demoLogin`, or `public`). */
export function withPublicApiRateLimit<Arguments extends unknown[] = []>(
  handler: ApiRouteHandler<Arguments>,
  category: Exclude<ApiRateLimitCategory, "protected">
): ApiRouteHandler<Arguments> {
  return withApiRateLimit(handler, category);
}
