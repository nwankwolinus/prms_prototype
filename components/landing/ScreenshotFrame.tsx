import Image from "next/image";
import { isScreenshotSlotVisible, type LandingScreenshot } from "@/lib/landingConfig";

export function ScreenshotFrame({ screenshot, label, exists, isProduction = process.env.NODE_ENV === "production" }: { screenshot: LandingScreenshot; label: string; exists: boolean; isProduction?: boolean }) {
  if (!isScreenshotSlotVisible(exists, isProduction)) return null;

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
