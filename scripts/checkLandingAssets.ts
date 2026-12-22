import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { LANDING_SCREENSHOTS } from "../lib/landingConfig";

const landingDirectory = join(process.cwd(), "public", "landing");
const missing: string[] = [];
for (const screenshot of LANDING_SCREENSHOTS) {
  const file = join(landingDirectory, screenshot.filename);
  if (!existsSync(file)) {
    missing.push(screenshot.filename);
    console.error(`MISSING public/landing/${screenshot.filename}`);
    continue;
  }
  const size = statSync(file).size;
  if (size >= 250 * 1024) {
    missing.push(`${screenshot.filename} (over 250 KB)`);
    console.error(`TOO LARGE public/landing/${screenshot.filename}: ${size} bytes`);
  } else {
    console.log(`OK public/landing/${screenshot.filename} (${size} bytes)`);
  }
}
if (missing.length) {
  console.error(`Landing screenshots missing or invalid: ${missing.length}`);
  process.exitCode = 1;
} else {
  console.log("All landing screenshots are present and under 250 KB.");
}
