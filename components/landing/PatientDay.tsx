"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ScreenshotFrame } from "@/components/landing/ScreenshotFrame";
import { isScreenshotSlotVisible, LANDING_SCREENSHOTS } from "@/lib/landingConfig";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const steps = [
  { time: "08:30", role: "Receptionist", action: "Registers the patient and books an appointment.", shot: "dashboard", label: "Patient registration and appointment" },
  { time: "09:00", role: "Doctor", action: "Opens an encounter and records a diagnosis, consultation note, and treatment plan.", shot: "patient-record", label: "Clinical encounter" },
  { time: "09:20", role: "Doctor", action: "Adds a prescription and requests a laboratory test.", shot: "patient-record", label: "Prescription and lab request" },
  { time: "10:15", role: "Lab Technician", action: "Enters the laboratory result against the request.", shot: "lab-result-entry", label: "Laboratory result" },
  { time: "10:45", role: "Pharmacist", action: "Dispenses the prescribed medicine.", shot: "roles-sidebar-pharmacist", label: "Pharmacy workspace" },
  { time: "11:30", role: "Receptionist", action: "Issues the invoice and records its payment.", shot: "invoice-payments", label: "Billing screen" },
  { time: "17:00", role: "Administrator", action: "Reviews the management report.", shot: "dashboard", label: "Management report" },
];

export function PatientDay({ screenshotAvailability, isProduction = process.env.NODE_ENV === "production" }: { screenshotAvailability: Record<string, boolean>; isProduction?: boolean }) {
  const root = useRef<HTMLElement>(null);
  const firstAvailableStepIndex = steps.findIndex((step) =>
    isScreenshotSlotVisible(screenshotAvailability[step.shot] ?? false, isProduction)
  );
  const hasScreenshotColumn = firstAvailableStepIndex !== -1;
  useGSAP(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frames = gsap.utils.toArray<HTMLElement>("[data-day-frame]");
    if (reduced || frames.length < 2) return;
    frames.slice(1).forEach((frame) => { frame.hidden = true; });
    steps.forEach((_, index) => {
      ScrollTrigger.create({
        trigger: `[data-day-step="${index}"]`,
        start: "top center",
        end: "bottom center",
        onEnter: () => frames.forEach((item) => { item.hidden = Number(item.dataset.dayFrame) !== index; }),
        onEnterBack: () => frames.forEach((item) => { item.hidden = Number(item.dataset.dayFrame) !== index; }),
      });
    });
  }, { scope: root });

  return (
    <section ref={root} className="patient-day" aria-labelledby="patient-day-title">
      <div className="section-heading">
        <p className="eyebrow">A connected workflow</p>
        <h2 id="patient-day-title">One patient, one day.</h2>
        <p>A sample day. Demo data, not a real patient.</p>
      </div>
      <div className={`day-layout${hasScreenshotColumn ? "" : " day-layout-text-only"}`}>
        <ol className="day-timeline">
          {steps.map((step, index) => (
            <li key={step.time} data-day-step={index} className="day-step">
              <time>{step.time}</time>
              <div><strong>{step.role}</strong><p>{step.action}</p></div>
            </li>
          ))}
        </ol>
        {hasScreenshotColumn && <div className="day-pinned" aria-label="Workflow screenshots">
          {steps.map((step, index) => {
            const exists = screenshotAvailability[step.shot] ?? false;
            if (!isScreenshotSlotVisible(exists, isProduction)) return null;
            return (
              <div key={step.time} data-day-frame={index} hidden={index !== firstAvailableStepIndex}>
                <ScreenshotFrame screenshot={LANDING_SCREENSHOTS.find((item) => item.id === step.shot)!} exists={exists} isProduction={isProduction} label={step.label} />
              </div>
            );
          })}
        </div>}
      </div>
    </section>
  );
}
