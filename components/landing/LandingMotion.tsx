"use client";

import { useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface LandingMotionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Scoped GSAP motion wrapper for the SRSH PRMS landing page.
 * Honors `prefers-reduced-motion: reduce` and animates subtle GPU transforms
 * without hiding content at opacity 0 before or during hydration.
 */
export function LandingMotion({ children, className }: LandingMotionProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
          standardMotion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          const conditions = context.conditions;
          if (!conditions || conditions.reduceMotion) {
            gsap.set("[data-hero-reveal], [data-scroll-reveal]", {
              clearProps: "transform",
              y: 0,
            });
            return;
          }

          const heroTargets = gsap.utils.toArray<HTMLElement>("[data-hero-reveal]");
          if (heroTargets.length > 0) {
            gsap.from(heroTargets, {
              y: 10,
              duration: 0.45,
              stagger: 0.06,
              ease: "power2.out",
              clearProps: "transform",
            });
          }

          const scrollTargets = gsap.utils.toArray<HTMLElement>("[data-scroll-reveal]");
          scrollTargets.forEach((target) => {
            const rect = target.getBoundingClientRect();
            if (rect.top < window.innerHeight * 0.95) {
              return;
            }
            gsap.from(target, {
              y: 14,
              duration: 0.45,
              ease: "power2.out",
              clearProps: "transform",
              scrollTrigger: {
                trigger: target,
                start: "top 90%",
                once: true,
              },
            });
          });
        }
      );

      return () => {
        mm.revert();
      };
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
