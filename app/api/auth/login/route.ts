/**
 * app/api/auth/login/route.ts
 *
 * POST /api/auth/login
 *
 * HTTP boundary layer for user authentication.
 *
 * RESPONSIBILITIES:
 *   - Parse and validate the incoming JSON request body
 *   - Delegate credential verification to authService.login()
 *   - Set the HttpOnly JWT cookie on successful authentication
 *   - Return standardised API responses via utils/apiResponse.ts
 *
 * EXPLICITLY NOT RESPONSIBLE FOR:
 *   - Verifying passwords         → services/authService.ts
 *   - Signing tokens              → lib/jwt.ts
 *   - Database queries            → services/authService.ts
 *   - Hashing logic               → lib/password.ts
 *
 * DESIGN NOTES:
 *   - A single try/catch wraps the entire handler. Any unexpected
 *     error (network, database, malformed JSON) is caught here and
 *     returned as a 500 response. This keeps CC minimal — there is
 *     no nested error handling.
 *
 *   - The JWT is set as an HttpOnly cookie, not returned in the
 *     response body. This prevents client-side JavaScript from
 *     accessing the token, mitigating XSS token theft.
 *
 *   - Cookie attributes are defined as constants at the top of
 *     this file so they are visible, auditable, and easy to change
 *     without searching through the handler logic.
 *
 *   - The authService returns a discriminated union (AuthResult).
 *     This means the handler needs only a single if/else — no
 *     nested conditionals required to handle failure cases.
 *
 * CYCLOMATIC COMPLEXITY:
 *   POST handler: CC = 3
 *     +1  function entry
 *     +1  authService result check (success / failure)
 *     +1  try/catch decision point
 */

import { NextRequest, NextResponse } from "next/server";
import { login }                     from "@/services/authService";
import { successResponse, errorResponse, isMalformedJsonError } from "@/utils/apiResponse";
import { AUTH_COOKIE_NAME }          from "@/utils/constants";
import { PublicUser }                from "@/types";
import { LoginRequestSchema } from "@/types/auth";
import { getClientIp } from "@/lib/rateLimit";
import {
  getLoginAttemptStore,
  LoginAttemptStore,
} from "@/lib/loginRateLimit";
import type { AuthResult } from "@/services/authService";

// ─── Cookie Configuration ─────────────────────────────────────────────────────

/**
 * Cookie attributes defined as constants.
 * Centralising them here means security decisions are visible
 * and auditable at a glance — not buried inside handler logic.
 */
const COOKIE_CONFIG = {
  httpOnly: true,     // Inaccessible to client-side JavaScript — prevents XSS theft
  secure:   process.env.NODE_ENV === "production", // HTTPS only in production
  sameSite: "lax",   // Additional browser-side protection alongside Proxy Origin validation
  maxAge:   8 * 60 * 60, // 8 hours in seconds — matches JWT expiry in lib/jwt.ts
  path:     "/",         // Cookie is sent with every request to this domain
} as const;

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
const TOO_MANY_ATTEMPTS_MESSAGE = "Too many attempts, try again later";
const LIMITER_UNAVAILABLE_MESSAGE = "Login is temporarily unavailable. Please try again later.";

// ─── Response Type ────────────────────────────────────────────────────────────

/** Shape of the data returned in a successful login response. */
interface LoginResponseData {
  user: PublicUser;
}

// ─── POST Handler ─────────────────────────────────────────────────────────────

/**
 * POST /api/auth/login
 *
 * Accepts: { email: string, password: string }
 * Returns: { success, message, data: { user } } + HttpOnly cookie
 *
 * CC = 3
 */
interface LoginRouteDependencies {
  authenticate: (credentials: { email: string; password: string }) => Promise<AuthResult>;
  getStore: () => Promise<LoginAttemptStore>;
  getIp: (request: NextRequest) => string | null;
}

export function createLoginPost(dependencies: LoginRouteDependencies) {
 return async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body: unknown = await request.json();
    const parsed = LoginRequestSchema.safeParse(body);
    if (!parsed.success) return errorResponse("Login details are invalid.", 400);

    const ip = dependencies.getIp(request);
    if (!ip) {
      console.error("[POST /api/auth/login] login limiter store is down: trusted client IP unavailable");
      return errorResponse(LIMITER_UNAVAILABLE_MESSAGE, 503);
    }
    let store: LoginAttemptStore;
    let ipLimit: Awaited<ReturnType<LoginAttemptStore["consumeIpAttempt"]>>;
    try {
      store = await dependencies.getStore();
      ipLimit = await store.consumeIpAttempt(ip);
    } catch {
      console.error("[POST /api/auth/login] login limiter store is down");
      return errorResponse(LIMITER_UNAVAILABLE_MESSAGE, 503);
    }
    if (!ipLimit.allowed) {
      const response = errorResponse(TOO_MANY_ATTEMPTS_MESSAGE, 429);
      response.headers.set("Retry-After", String(Math.max(1, Math.ceil((ipLimit.resetAt - Date.now()) / 1000))));
      return response;
    }

    // ── Parse Request Body ────────────────────────────────────────────────────

    // ── Delegate to Service Layer ─────────────────────────────────────────────

    // authService.login() handles all credential logic.
    // This handler does not know HOW authentication works —
    // only what to do with the result.
    const result = await dependencies.authenticate(parsed.data);

    // ── Handle Failure ────────────────────────────────────────────────────────

    if (!result.success) {
      let accountLimit: Awaited<ReturnType<LoginAttemptStore["recordFailedAccountAttempt"]>>;
      try {
        accountLimit = await store.recordFailedAccountAttempt(parsed.data.email);
      } catch {
        console.error("[POST /api/auth/login] login limiter store is down");
        return errorResponse(LIMITER_UNAVAILABLE_MESSAGE, 503);
      }
      return accountLimit.allowed
        ? errorResponse(INVALID_CREDENTIALS_MESSAGE, 401)
        : errorResponse(TOO_MANY_ATTEMPTS_MESSAGE, 429);
    }

    try {
      await store.resetAccountFailures(parsed.data.email);
    } catch {
      console.error("[POST /api/auth/login] login limiter store is down");
      return errorResponse(LIMITER_UNAVAILABLE_MESSAGE, 503);
    }

    // ── Handle Success ────────────────────────────────────────────────────────

    // Build the success response first, then attach the cookie to it.
    const response = successResponse<LoginResponseData>(
      "Login successful.",
      { user: result.user },
      200
    );

    // Set the JWT as an HttpOnly cookie.
    // The token never appears in the response body — only in the cookie.
    response.cookies.set(AUTH_COOKIE_NAME, result.token, COOKIE_CONFIG);

    return response;

  } catch (error) {
    if (isMalformedJsonError(error)) {
      return errorResponse("Request body must be valid JSON.", 400);
    }
    // ── Unexpected Errors ─────────────────────────────────────────────────────

    // Catches: malformed JSON, database connection failures,
    // any unhandled exception from the service layer.
    console.error("[POST /api/auth/login] authentication failed unexpectedly");
    void error;
    return errorResponse("An unexpected error occurred. Please try again.", 500);
  }
 };
}

export const POST = createLoginPost({
  authenticate: login,
  getStore: getLoginAttemptStore,
  getIp: (request) => getClientIp(request, {
    production: process.env.NODE_ENV === "production",
    netlify: process.env.NETLIFY === "true",
  }),
});
