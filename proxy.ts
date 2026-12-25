import { NextRequest, NextResponse } from "next/server";
import { extractTokenFromCookie, verifyToken } from "@/lib/jwt";
import { hasTrustedRequestOrigin } from "@/lib/requestOrigin";
import { DEFAULT_REDIRECT, LOGIN_ROUTE, PROTECTED_ROUTES } from "@/utils/constants";

const AUTH_ONLY_ROUTES = [LOGIN_ROUTE];
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTES.some((route) => pathname.startsWith(route));
}

function isApiRequest(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function redirectTo(path: string, request: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(path, request.url));
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  if (
    isApiRequest(pathname) &&
    STATE_CHANGING_METHODS.has(request.method) &&
    !hasTrustedRequestOrigin(request, {
      configuredOrigin: process.env.APP_ORIGIN,
      production: process.env.NODE_ENV === "production",
    })
  ) {
    return NextResponse.json(
      { success: false, message: "Request origin is not allowed.", data: null },
      { status: 403 }
    );
  }

  const token = extractTokenFromCookie(request.headers.get("cookie"));
  if (pathname === "/") {
    if (token && (await verifyToken(token)).valid) {
      return redirectTo(DEFAULT_REDIRECT, request);
    }
    return NextResponse.next();
  }
  if (isApiRequest(pathname)) {
    if (!isProtectedRoute(pathname)) return NextResponse.next();
    if (!token || !(await verifyToken(token)).valid) return redirectTo(LOGIN_ROUTE, request);
    return NextResponse.next();
  }

  if (AUTH_ONLY_ROUTES.some((route) => pathname.startsWith(route))) {
    if (token && (await verifyToken(token)).valid) return redirectTo(DEFAULT_REDIRECT, request);
    return NextResponse.next();
  }
  if (isProtectedRoute(pathname) && (!token || !(await verifyToken(token)).valid)) {
    return redirectTo(LOGIN_ROUTE, request);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
