import "server-only";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { LANDING_SCREENSHOTS } from "@/lib/landingConfig";

export function getLandingScreenshotAvailability(): Record<string, boolean> {
  return Object.fromEntries(
    LANDING_SCREENSHOTS.map((screenshot) => [
      screenshot.id,
      existsSync(join(process.cwd(), "public", "landing", screenshot.filename)),
    ])
  );
}
