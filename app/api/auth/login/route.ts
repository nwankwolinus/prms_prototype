import { login } from "@/services/authService";
import { getTrustedClientIp } from "@/lib/rateLimit";
import { getLoginAttemptStore } from "@/lib/loginRateLimit";
import { createLoginPost } from "@/lib/loginRoute";

export const POST = createLoginPost({
  authenticate: login,
  getStore: getLoginAttemptStore,
  getIp: getTrustedClientIp,
});
