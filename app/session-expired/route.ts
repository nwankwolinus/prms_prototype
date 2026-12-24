import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookie } from "@/lib/authCookie";

export function GET(request: NextRequest): NextResponse {
  const response = NextResponse.redirect(new URL("/login", request.url));
  return clearAuthCookie(response);
}
