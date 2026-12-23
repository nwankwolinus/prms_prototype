"use client";

import { useEffect, useState } from "react";
import { WHATSAPP_URL } from "@/lib/landingConfig";

export function FloatingContact() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const target = document.getElementById("demo");
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), { threshold: 0.12 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  if (!visible) return null;
  return (
    <aside className="floating-contact" aria-label="Contact options">
      {WHATSAPP_URL && <a className="floating-whatsapp" href={WHATSAPP_URL} target="_blank" rel="noreferrer" aria-label="Contact PRMS on WhatsApp">WhatsApp</a>}
      <a className="floating-demo" href="#demo">Demo / chat</a>
    </aside>
  );
}
