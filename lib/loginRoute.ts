import { NextRequest, NextResponse } from "next/server";
import { successResponse, errorResponse, isMalformedJsonError } from "@/utils/apiResponse";
import { AUTH_COOKIE_NAME } from "@/utils/constants";
import type { PublicUser } from "@/types";
import { LoginRequestSchema } from "@/types/auth";
import type { LoginAttemptStore } from "@/lib/loginRateLimit";
import type { AuthResult } from "@/services/authService";

const COOKIE_CONFIG = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 8 * 60 * 60,
  path: "/",
} as const;

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
const TOO_MANY_ATTEMPTS_MESSAGE = "Too many attempts, try again later";
const LIMITER_UNAVAILABLE_MESSAGE = "Login is temporarily unavailable. Please try again later.";

interface LoginResponseData {
  user: PublicUser;
}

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

      const result = await dependencies.authenticate(parsed.data);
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

      const response = successResponse<LoginResponseData>(
        "Login successful.",
        { user: result.user },
        200
      );
      response.cookies.set(AUTH_COOKIE_NAME, result.token, COOKIE_CONFIG);
      return response;
    } catch (error) {
      if (isMalformedJsonError(error)) {
        return errorResponse("Request body must be valid JSON.", 400);
      }
      console.error("[POST /api/auth/login] authentication failed unexpectedly");
      void error;
      return errorResponse("An unexpected error occurred. Please try again.", 500);
    }
  };
}
