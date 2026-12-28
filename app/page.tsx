import type { Metadata } from "next";
import Image from "next/image";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { DemoForm } from "@/components/landing/DemoForm";
import { ScreenshotFrame } from "@/components/landing/ScreenshotFrame";
import { ModuleLoop } from "@/components/landing/ModuleLoop";
import { RoleSwitcher } from "@/components/landing/RoleSwitcher";
import { PatientDay } from "@/components/landing/PatientDay";
import { LandingFaq } from "@/components/landing/LandingFaq";
import { FloatingContact } from "@/components/landing/FloatingContact";
import { DEMO_ENTRY_URL, getDemoLinkAttributes, PHOTOGRAPHER_CREDIT } from "@/lib/landingConfig";
import { LANDING_SCREENSHOTS } from "@/lib/landingConfig";
import { getLandingScreenshotAvailability } from "@/lib/landingAssets";
import { isDemoMode } from "@/lib/demoMode";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "PRMS | Connected hospital care",
  description: "Every patient journey. One connected system for hospital care.",
  openGraph: {
    title: "PRMS | Connected hospital care",
    description: "Every patient journey. One connected system for hospital care.",
    type: "website",
    url: DEMO_ENTRY_URL,
  },
};

export const dynamic = "force-dynamic";

export default function LandingPage() {
  if (isDemoMode()) redirect("/login");
  const screenshotAvailability = getLandingScreenshotAvailability();
  const isProduction = process.env.NODE_ENV === "production";
  const demoLinkAttributes = getDemoLinkAttributes();
  const screenshot = (id: string) => LANDING_SCREENSHOTS.find((item) => item.id === id)!;
  return (
    <main className="landing">
      <LandingHeader />
      <section id="top" className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">Hospital care, connected</p>
            <h1>Every patient journey. One connected system.</h1>
            <p className="hero-lede">
              Records, clinical care, appointments, pharmacy, laboratory and billing in one role-based platform.
            </p>
            <div className="hero-actions">
              <a className="button button-orange" {...demoLinkAttributes}>Try the Live Demo</a>
              <a className="button button-outline" href="#demo">Book a Demo</a>
            </div>
            <a className="text-link" href="#features">Explore features ↓</a>
          </div>
          <div className="hero-visual">
            <Image className="clinician" src="/landing/clinician.jpg" alt="African clinician working with a laptop" width={1600} height={1067} priority />
            <figure className="login-preview">
              <Image src="/images/prms-login-preview.png" alt="PRMS staff login screen" width={1280} height={720} />
              <figcaption>Login preview</figcaption>
            </figure>
          </div>
        </div>
      </section>
      <section id="demo" className="demo-section">
        <div className="demo-card">
          <p className="eyebrow">See PRMS in action</p>
          <h2>Book a product demonstration</h2>
          <p>Tell us a little about your facility and we’ll arrange a time to walk you through PRMS.</p>
          <DemoForm />
        </div>
      </section>
      <section className="watch-section" aria-labelledby="watch-title">
        <div className="section-heading watch-heading">
          <p className="eyebrow">A closer look</p>
          <h2 id="watch-title">Watch what happens</h2>
          <p>Four actions visible in the current PRMS app.</p>
        </div>
        <div className="watch-rows">
          <article className={`watch-row${isProduction && !screenshotAvailability["double-booking-refused"] ? " watch-row-no-image" : ""}`}>
            <div><span className="oversized-number">01</span><h3>A doctor’s time is protected</h3><p>PRMS refuses an appointment when that doctor already has an overlapping booking.</p></div>
            <ScreenshotFrame screenshot={screenshot("double-booking-refused")} exists={screenshotAvailability["double-booking-refused"]} label="Appointment conflict refused" />
          </article>
          <article className={`watch-row watch-row-reverse${isProduction && !screenshotAvailability["invoice-payments"] ? " watch-row-no-image" : ""}`}>
            <div><span className="oversized-number">02</span><h3>Payment records in Billing</h3><p>Payment records show amount, method and invoice allocation.</p></div>
            <ScreenshotFrame screenshot={screenshot("invoice-payments")} exists={screenshotAvailability["invoice-payments"]} label="Billing screen payment records" />
          </article>
          <article className={`watch-row${isProduction && !screenshotAvailability["lab-result-entry"] ? " watch-row-no-image" : ""}`}>
            <div><span className="oversized-number">03</span><h3>Lab results are recorded against requests</h3><p>A laboratory technician can record observations and a result narrative for a request.</p></div>
            <ScreenshotFrame screenshot={screenshot("lab-result-entry")} exists={screenshotAvailability["lab-result-entry"]} label="Laboratory result entry" />
          </article>
          <article className={`watch-row watch-row-reverse${isProduction && !screenshotAvailability["patient-record"] ? " watch-row-no-image" : ""}`}>
            <div><span className="oversized-number">04</span><h3>Clinical records are role checked</h3><p>Doctors and administrators can view clinical encounter records, subject to the record’s access rules.</p></div>
            <ScreenshotFrame screenshot={screenshot("patient-record")} exists={screenshotAvailability["patient-record"]} label="Patient record view" />
          </article>
        </div>
      </section>
      <ModuleLoop />
      <PatientDay screenshotAvailability={screenshotAvailability} isProduction={isProduction} />
      <RoleSwitcher screenshotAvailability={screenshotAvailability} isProduction={isProduction} />
      <section className="built-section" aria-labelledby="built-title">
        <p className="eyebrow">Built with</p>
        <h2 id="built-title">Tools behind the work.</h2>
        <div className="built-names"><span>Next.js</span><span>TypeScript</span><span>MongoDB</span></div>
      </section>
      <LandingFaq />
      <section className="closing-section">
        <p className="eyebrow">PRMS</p>
        <h2>Ready to bring your hospital together?</h2>
        <p>Explore the PRMS live demo with sample data.</p>
        <div className="closing-actions">
          <a className="button closing-button" {...demoLinkAttributes}>Try the Live Demo</a>
          <a className="text-link closing-sign-in" href="/login">Staff sign in</a>
        </div>
      </section>
      <footer className="landing-footer">
        <a className="footer-brand" href="#top"><span aria-hidden="true">⌁</span> PRMS</a>
        <span>Hospital Management Solutions</span>
        <span>Clinician photo: {PHOTOGRAPHER_CREDIT}, Unsplash</span>
        <a className="footer-sign-in" href="/login">Staff sign in</a>
        <a href="#top">Back to top ↑</a>
      </footer>
      <FloatingContact />
    </main>
  );
}
