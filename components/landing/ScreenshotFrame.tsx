import Image from "next/image";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { LANDING_SCREENSHOTS } from "@/lib/landingConfig";

export function ScreenshotFrame({ id, label }: { id: string; label: string }) {
  const screenshot = LANDING_SCREENSHOTS.find((item) => item.id === id);
  if (!screenshot) throw new Error(`Unknown landing screenshot: ${id}`);
  const available = existsSync(join(process.cwd(), "public", "landing", screenshot.filename));
  return (
    <figure className="landing-shot">
      <div className="landing-shot-frame" style={{ aspectRatio: `${screenshot.width} / ${screenshot.height}` }}>
        {available ? <Image
          src={`/landing/${screenshot.filename}`}
          alt={screenshot.alt}
          width={screenshot.width}
          height={screenshot.height}
          className="landing-shot-image"
        /> : <div className="landing-shot-placeholder">Screenshot needed: {label}</div>}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
