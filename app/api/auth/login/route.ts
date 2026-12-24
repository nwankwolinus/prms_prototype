import { NextRequest } from "next/server";
import { login } from "@/services/authService";
import { getClientIp } from "@/lib/rateLimit";
import { getLoginAttemptStore } from "@/lib/loginRateLimit";
import { createLoginPost } from "@/lib/loginRoute";

export const POST = createLoginPost({
  authenticate: login,
  getStore: getLoginAttemptStore,
  getIp: (request: NextRequest) => getClientIp(request, {
    production: process.env.NODE_ENV === "production",
    netlify: process.env.NETLIFY === "true",
  }),
});
