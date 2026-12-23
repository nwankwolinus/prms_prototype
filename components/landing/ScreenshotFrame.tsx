import Image from "next/image";
import type { LandingScreenshot } from "@/lib/landingConfig";

export function ScreenshotFrame({ screenshot, label, exists }: { screenshot: LandingScreenshot; label: string; exists: boolean }) {
  return (
    <figure className="landing-shot">
      <div className="landing-shot-frame" style={{ aspectRatio: `${screenshot.width} / ${screenshot.height}` }}>
        {exists ? <Image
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
