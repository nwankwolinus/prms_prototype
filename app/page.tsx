import type { Metadata } from "next";
import Image from "next/image";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { DemoForm } from "@/components/landing/DemoForm";
import { DEMO_URL, PHOTOGRAPHER_CREDIT } from "@/lib/landingConfig";

export const metadata: Metadata = {
  title: "PRMS | Connected hospital care",
  description: "Every patient journey. One connected system for hospital care.",
  openGraph: {
    title: "PRMS | Connected hospital care",
    description: "Every patient journey. One connected system for hospital care.",
    type: "website",
    url: DEMO_URL,
  },
};

export default function LandingPage() {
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
              <a className="button button-orange" href={DEMO_URL} target="_blank" rel="noreferrer">Try the Live Demo</a>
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
      <footer className="landing-footer">
        <span>PRMS · Hospital Management Solutions</span>
        <span>Clinician photo: {PHOTOGRAPHER_CREDIT}, Unsplash</span>
      </footer>
    </main>
  );
}
