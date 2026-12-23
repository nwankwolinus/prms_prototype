import { NextRequest, NextResponse } from "next/server";
import {
  extractTokenFromCookie,
  verifyToken,
} from "@/lib/jwt";
import { hasTrustedRequestOrigin } from "@/lib/requestOrigin";
import {
  DEFAULT_REDIRECT,
  LOGIN_ROUTE,
  PROTECTED_ROUTES,
} from "@/utils/constants";

const PUBLIC_ROUTES = ["/api/auth/login", "/api/auth/demo-login"];
const AUTH_ONLY_ROUTES = [LOGIN_ROUTE];
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface ProxyDependencies {
  extractTokenFromCookie: typeof extractTokenFromCookie;
  verifyToken: typeof verifyToken;
  hasTrustedRequestOrigin: typeof hasTrustedRequestOrigin;
}

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => pathname.startsWith(route));
}

function isAuthOnlyRoute(pathname: string): boolean {
  return AUTH_ONLY_ROUTES.some((route) => pathname.startsWith(route));
}

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTES.some((route) => pathname.startsWith(route));
}

function isApiRequest(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function redirectTo(path: string, request: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(path, request.url));
}

function isStateChangingApiRequest(request: NextRequest): boolean {
  return (
    isApiRequest(request.nextUrl.pathname) &&
    STATE_CHANGING_METHODS.has(request.method)
  );
}

/**
 * Creates the Next.js proxy entrypoint for IP-independent boundary controls
 * (CSRF/origin verification and session route gating).
 *
 * IP-based API rate limiting and demo reset checks run at the Serverless
 * Route Handler boundary via `@/lib/apiRateLimit` so Netlify deployments
 * receive verified `x-nf-client-connection-ip` ingress headers reliably.
 */
export function createProxy(
  overrides: Partial<ProxyDependencies> = {}
): (request: NextRequest) => Promise<NextResponse> {
  const dependencies: ProxyDependencies = {
    extractTokenFromCookie,
    verifyToken,
    hasTrustedRequestOrigin,
    ...overrides,
  };

  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const { pathname } = request.nextUrl;
    if (
      isStateChangingApiRequest(request) &&
      !dependencies.hasTrustedRequestOrigin(request, {
        configuredOrigin: process.env.APP_ORIGIN,
        production: process.env.NODE_ENV === "production",
      })
    ) {
      return NextResponse.json(
        { success: false, message: "Request origin is not allowed.", data: null },
        { status: 403 }
      );
    }

    const token = dependencies.extractTokenFromCookie(request.headers.get("cookie"));
    if (pathname === "/") {
      if (token && (await dependencies.verifyToken(token)).valid) {
        return redirectTo(DEFAULT_REDIRECT, request);
      }
      return NextResponse.next();
    }
    if (isPublicRoute(pathname)) return NextResponse.next();
    if (isAuthOnlyRoute(pathname)) {
      if (token && (await dependencies.verifyToken(token)).valid) {
        return redirectTo(DEFAULT_REDIRECT, request);
      }
      return NextResponse.next();
    }

    if (isProtectedRoute(pathname)) {
      if (!token || !(await dependencies.verifyToken(token)).valid) {
        return redirectTo(LOGIN_ROUTE, request);
      }
    }

    return NextResponse.next();
  };
}

export const proxy = createProxy();

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};

