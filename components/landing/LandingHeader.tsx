"use client";

import { useEffect, useState } from "react";

export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="landing-header">
      <a className="brand" href="#top" onClick={closeMenu}>
        <span aria-hidden="true">⌁</span> PRMS
      </a>
      <button
        className="menu-toggle"
        type="button"
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        aria-controls="main-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
      </button>
      <nav id="main-navigation" className={menuOpen ? "nav-open" : ""} aria-label="Main navigation">
        <a href="#features" onClick={closeMenu}>Platform</a>
        <a href="#demo" onClick={closeMenu}>Book a demo</a>
        <a className="sign-in" href="/login" onClick={closeMenu}>Sign in</a>
      </nav>
    </header>
  );
}
