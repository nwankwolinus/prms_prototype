/**
 * lib/landingConfig.ts
 * Verified configuration, architectural summary, and complexity metrics
 * for the SRSH PRMS Prototype Preview landing page.
 */
import { LOGIN_ROUTE } from "@/utils/constants";

export const DEMO_URL = "https://prms-demo.netlify.app";
export const PHOTOGRAPHER_CREDIT = "<photographer name>";
export const WHATSAPP_URL = process.env.NEXT_PUBLIC_WHATSAPP_URL || undefined;

export const SITE_BRAND = {
  shortName: "SRSH PRMS",
  title: "SRSH PRMS | Prototype Preview",
  hospitalName: "St. Raphael Specialist Hospital",
  systemName: "Patient Record Management System",
  badge: "Prototype Preview",
} as const;

export const PRIMARY_CTA = {
  label: "Explore the PRMS",
  href: LOGIN_ROUTE,
} as const;

export const PROTOTYPE_DISCLAIMER =
  "All displayed patient records are synthetic sample data. No real patient information is used." as const;

export interface CapabilityItem {
  id: string;
  title: string;
  summary: string;
  scopeNote: string;
}

export const PATIENT_CAPABILITIES: readonly CapabilityItem[] = [
  {
    id: "registration",
    title: "Patient Registration",
    summary:
      "Structured intake for demographics, emergency contacts, allergies, blood group, and initial clinical metadata with inline validation.",
    scopeNote: "Schema-validated intake",
  },
  {
    id: "records",
    title: "Structured Patient Records",
    summary:
      "Centralised longitudinal record view organising medical history, consultations, prescriptions, laboratory results, and billing entries.",
    scopeNote: "Audit-ready record layout",
  },
  {
    id: "search",
    title: "Patient Search & Directory",
    summary:
      "Fast query and filtering across registered synthetic patient profiles so staff can locate charts without navigating cluttered tables.",
    scopeNote: "Role-scoped retrieval",
  },
  {
    id: "clinical-coordination",
    title: "Appointments, Lab & Pharmacy",
    summary:
      "Dedicated department views connecting reception scheduling, clinical consultations, diagnostic lab orders, and medication dispensing.",
    scopeNote: "5-role RBAC workflow",
  },
  {
    id: "reporting",
    title: "Patient & Management Reports",
    summary:
      "Printable clinical summary views and aggregated operational reporting generated from verified database queries.",
    scopeNote: "Print & summary support",
  },
  {
    id: "access-control",
    title: "Role-Based Access & Security",
    summary:
      "HTTP-only JWT session enforcement, route-level protection, origin checks, and rate-limited authentication across Admin, Doctor, Receptionist, Pharmacist, and Lab Technician roles.",
    scopeNote: "Fail-closed boundaries",
  },
];

export interface StackLayer {
  name: string;
  role: string;
  detail: string;
}

export const TECH_STACK: readonly StackLayer[] = [
  {
    name: "TypeScript",
    role: "Static Type Safety",
    detail:
      "Strict end-to-end typing across domain models, API payloads, role permissions, and UI components.",
  },
  {
    name: "Next.js",
    role: "App Router & Route Protection",
    detail:
      "Server-rendered React views paired with protected API route handlers and request-boundary enforcement.",
  },
  {
    name: "React",
    role: "Component Architecture",
    detail:
      "Modular clinical forms, shared UI primitives, and responsive layouts tailored for desktop and tablet workflows.",
  },
  {
    name: "MongoDB",
    role: "Document Persistence",
    detail:
      "Mongoose-modeled collections for synthetic patient records, clinical encounters, appointments, billing, and audit logs.",
  },
];

export interface MetricSnapshotItem {
  label: string;
  value: string;
  sublabel: string;
}

/**
 * Sourced directly from Sprint 10 static analysis extraction
 * (`metrics-extraction-2026-12-09T10-25-10-036Z.json` & `docs/sprint10-quality-security-review.md`).
 */
export const MAINTAINABILITY_METRICS: readonly MetricSnapshotItem[] = [
  {
    label: "Measured Functions",
    value: "835",
    sublabel: "Parsed across TypeScript & TSX modules",
  },
  {
    label: "Mean McCabe CC",
    value: "2.78",
    sublabel: "Total CC 2,324; only 8 functions > 10",
  },
  {
    label: "Mean Halstead Volume",
    value: "428.49",
    sublabel: "Vocabulary mean 26.52 · Difficulty 6.77",
  },
  {
    label: "Mean Halstead Effort",
    value: "7,893.11",
    sublabel: "Targeted refactoring verified (CC 12 → 5)",
  },
];

export const EXPLORE_HIGHLIGHTS: readonly string[] = [
  "Staff authentication portal at /login protected by signed HTTP-only JWT cookies and Upstash rate limiting.",
  "Role-based workspace navigation spanning Administration, Doctor, Receptionist, Pharmacy, and Laboratory modules.",
  "Interactive patient registration, directory search, record inspection, and synthetic operational reporting.",
];
