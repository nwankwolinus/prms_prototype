import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { successResponse, errorResponse, isMalformedJsonError } from "@/utils/apiResponse";
import { AUTH_COOKIE_NAME } from "@/utils/constants";
import type { PublicUser } from "@/types";
import { LoginRequestSchema } from "@/types/auth";
import {
  LOGIN_LIMITER_DIAGNOSTIC_CODES,
  LoginRateLimiterError,
  type LoginAttemptStore,
  type LoginLimiterDiagnosticCode,
} from "@/lib/loginRateLimit";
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
    const requestId = randomUUID();
    const requestStartedAt = Date.now();
    let authenticationStartedAt: number | undefined;
    const logStage = (stage: string, outcome: "started" | "success" | "failure" | "complete", startedAt?: number) => {
      console.info(JSON.stringify({
        event: "login_diagnostic",
        stage,
        outcome,
        requestId,
        elapsedMs: startedAt === undefined ? 0 : Date.now() - startedAt,
      }));
    };
    const finish = (response: NextResponse): NextResponse => {
      console.info(JSON.stringify({
        event: "login_diagnostic",
        stage: "final_response_status",
        outcome: response.status >= 500 ? "failure" : "success",
        requestId,
        elapsedMs: Date.now() - requestStartedAt,
        status: response.status,
      }));
      return response;
    };
    const limiterUnavailable = (diagnosticCode: LoginLimiterDiagnosticCode): NextResponse => {
      const response = errorResponse(LIMITER_UNAVAILABLE_MESSAGE, 503);
      response.headers.set("x-login-diagnostic-code", diagnosticCode);
      response.headers.set("x-request-id", requestId);
      return finish(response);
    };
    const limiterCodeFrom = (
      error: unknown,
      fallback: LoginLimiterDiagnosticCode
    ): LoginLimiterDiagnosticCode =>
      error instanceof LoginRateLimiterError ? error.diagnosticCode : fallback;
    logStage("handler_entry", "success");
    try {
      const body: unknown = await request.json();
      const parsed = LoginRequestSchema.safeParse(body);
      if (!parsed.success) return finish(errorResponse("Login details are invalid.", 400));

      let ip: string | null;
      const ipStartedAt = Date.now();
      try {
        ip = dependencies.getIp(request);
      } catch {
        logStage("client_ip_resolution", "failure", ipStartedAt);
        return limiterUnavailable(LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected);
      }
      logStage("client_ip_resolution", ip ? "success" : "failure", ipStartedAt);
      if (!ip) {
        return limiterUnavailable(LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected);
      }
      let store: LoginAttemptStore;
      let ipLimit: Awaited<ReturnType<LoginAttemptStore["consumeIpAttempt"]>>;
      const storeStartedAt = Date.now();
      try {
        logStage("login_attempt_store_connection", "started");
        store = await dependencies.getStore();
        logStage("login_attempt_store_connection", "success", storeStartedAt);
      } catch (error) {
        logStage("login_attempt_store_connection", "failure", storeStartedAt);
        return limiterUnavailable(limiterCodeFrom(error, LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected));
      }
      try {
        ipLimit = await store.consumeIpAttempt(ip, requestId);
      } catch (error) {
        return limiterUnavailable(limiterCodeFrom(error, LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected));
      }
      if (!ipLimit.allowed) {
        const response = errorResponse(TOO_MANY_ATTEMPTS_MESSAGE, 429);
        response.headers.set("Retry-After", String(Math.max(1, Math.ceil((ipLimit.resetAt - Date.now()) / 1000))));
        return finish(response);
      }

      authenticationStartedAt = Date.now();
      logStage("authentication_service", "started");
      const result = await dependencies.authenticate(parsed.data);
      logStage("authentication_service", "success", authenticationStartedAt);
      authenticationStartedAt = undefined;
      if (!result.success) {
        let accountLimit: Awaited<ReturnType<LoginAttemptStore["recordFailedAccountAttempt"]>>;
        try {
          accountLimit = await store.recordFailedAccountAttempt(parsed.data.email, requestId);
        } catch (error) {
          return limiterUnavailable(limiterCodeFrom(error, LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected));
        }
        return finish(accountLimit.allowed
          ? errorResponse(INVALID_CREDENTIALS_MESSAGE, 401)
          : errorResponse(TOO_MANY_ATTEMPTS_MESSAGE, 429));
      }

      try {
        await store.resetAccountFailures(parsed.data.email, requestId);
      } catch (error) {
        return limiterUnavailable(limiterCodeFrom(error, LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected));
      }

      const response = successResponse<LoginResponseData>(
        "Login successful.",
        { user: result.user },
        200
      );
      response.cookies.set(AUTH_COOKIE_NAME, result.token, COOKIE_CONFIG);
      return finish(response);
    } catch (error) {
      if (authenticationStartedAt !== undefined) {
        logStage("authentication_service", "failure", authenticationStartedAt);
      }
      if (isMalformedJsonError(error)) {
        return finish(errorResponse("Request body must be valid JSON.", 400));
      }
      void error;
      return finish(errorResponse("An unexpected error occurred. Please try again.", 500));
    }
  };
}
