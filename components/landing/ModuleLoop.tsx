"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

const modules = ["Patient registration", "Appointments", "Clinical encounters", "Patient records", "Laboratory", "Pharmacy", "Invoices", "Payments", "Administration", "Management reports"];

export function ModuleLoop() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const track = root.current?.querySelector<HTMLElement>(".module-track");
    const viewport = root.current?.querySelector<HTMLElement>(".module-window");
    if (!track || !viewport || reduceMotion) return;
    const timeline = gsap.to(track, { yPercent: -50, duration: 24, ease: "none", repeat: -1 });
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting ? timeline.play() : timeline.pause(), { threshold: 0.05 });
    observer.observe(viewport);
    const pause = () => timeline.pause();
    const resume = () => { if (viewport.getBoundingClientRect().bottom > 0 && viewport.getBoundingClientRect().top < innerHeight) timeline.play(); };
    viewport.addEventListener("mouseenter", pause);
    viewport.addEventListener("mouseleave", resume);
    viewport.addEventListener("focusin", pause);
    viewport.addEventListener("focusout", resume);
    viewport.addEventListener("touchstart", pause, { passive: true });
    viewport.addEventListener("touchend", resume, { passive: true });
    return () => { observer.disconnect(); timeline.kill(); viewport.removeEventListener("mouseenter", pause); viewport.removeEventListener("mouseleave", resume); viewport.removeEventListener("focusin", pause); viewport.removeEventListener("focusout", resume); viewport.removeEventListener("touchstart", pause); viewport.removeEventListener("touchend", resume); };
  }, { scope: root });

  const moduleRows = (duplicate: boolean) => modules.map((name, index) => (
    <li className="module-row" key={`${duplicate ? "copy-" : ""}${name}`}>
      <span className="module-number">{String(index + 1).padStart(2, "0")}</span>
      <span>{name}</span>
    </li>
  ));

  return (
    <section className="module-section" aria-labelledby="module-title" ref={root}>
      <div className="module-heading">
        <p className="eyebrow">The day-to-day tools</p>
        <h2 id="module-title">Ten parts of the work, in one place.</h2>
      </div>
      <div className="module-window" tabIndex={0} aria-label="Scrolling list of PRMS modules. Focus or hover to pause.">
        <ul className="module-track">{moduleRows(false)}<li aria-hidden="true" className="module-duplicate"><ul>{moduleRows(true)}</ul></li></ul>
      </div>
      <p className="module-hint">Hover, focus, or touch the list to pause.</p>
    </section>
  );
}
