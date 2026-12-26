/**
 * components/layout/DashboardShell.tsx
 *
 * Responsive authenticated application shell — Client Component.
 * Provides:
 *   - Collapsible desktop sidebar & slide-over mobile drawer
 *   - Role-filtered navigation items with active route indicators
 *   - Top header bar with dynamic page title/breadcrumb, role badge,
 *     and profile dropdown menu with logout
 */

"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { UserRole } from "@/types";
import Badge from "@/components/ui/Badge";
import Dropdown from "@/components/ui/Dropdown";
import LogoutButton from "@/components/ui/LogoutButton";
import Logo from "@/components/ui/Logo";
import { DashboardRoleContext } from "@/components/layout/DashboardRoleContext";
import PageHeader from "@/components/ui/PageHeader";
import DemoWarningBanner from "@/components/layout/DemoWarningBanner";

interface DashboardShellProps {
  userRole: UserRole;
  userEmail: string;
  demoMode: boolean;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  roles: UserRole[];
  icon: string;
  section: "Main" | "Patient Care" | "Departments" | "Financial Management" | "Administration";
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    roles: [
      UserRole.ADMIN,
      UserRole.DOCTOR,
      UserRole.RECEPTIONIST,
      UserRole.PHARMACIST,
      UserRole.LABORATORY_TECHNICIAN,
    ],
    icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
    section: "Main",
  },
  {
    label: "Patient Search",
    href: "/dashboard/patients",
    roles: [UserRole.ADMIN, UserRole.DOCTOR, UserRole.RECEPTIONIST],
    icon: "M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.64 5.64a7.5 7.5 0 0011.01 11.01z",
    section: "Patient Care",
  },
  {
    label: "Appointments",
    href: "/dashboard/appointments",
    roles: [UserRole.ADMIN, UserRole.DOCTOR, UserRole.RECEPTIONIST],
    icon: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 012 2v13a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
    section: "Patient Care",
  },
  {
    label: "Register Patient",
    href: "/dashboard/patients/register",
    roles: [UserRole.ADMIN, UserRole.RECEPTIONIST],
    icon: "M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z",
    section: "Patient Care",
  },
  {
    label: "Patient Report",
    href: "/dashboard/reports/patients",
    roles: [UserRole.ADMIN],
    icon: "M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
    section: "Financial Management",
  },
  {
    label: "Administration",
    href: "/dashboard/administration",
    roles: [UserRole.ADMIN],
    icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
    section: "Administration",
  },
  {
    label: "Pharmacy",
    href: "/dashboard/pharmacy",
    roles: [UserRole.ADMIN, UserRole.PHARMACIST],
    icon: "M4 7h16M4 12h16M4 17h16",
    section: "Departments",
  },
  {
    label: "Laboratory",
    href: "/dashboard/laboratory",
    roles: [UserRole.ADMIN, UserRole.DOCTOR, UserRole.LABORATORY_TECHNICIAN],
    icon: "M9 3h6m-5 0v7.5L5.5 18a2 2 0 001.8 3h9.4a2 2 0 001.8-3L14 10.5V3",
    section: "Departments",
  },
  {
    label: "Billing",
    href: "/dashboard/billing",
    roles: [UserRole.ADMIN, UserRole.RECEPTIONIST],
    icon: "M3 5h18v14H3V5zm4 4h6m-6 4h10m-10 3h4",
    section: "Financial Management",
  },
  {
    label: "Management Reports",
    href: "/dashboard/reports/management",
    roles: [UserRole.ADMIN],
    icon: "M4 19V9m4 10V5m4 14v-7m4 7V3m4 16H2",
    section: "Financial Management",
  },
];

const NAV_SECTIONS: readonly NavItem["section"][] = [
  "Main",
  "Patient Care",
  "Departments",
  "Financial Management",
  "Administration",
];

const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: "Administrator",
  [UserRole.DOCTOR]: "Doctor",
  [UserRole.RECEPTIONIST]: "Receptionist",
  [UserRole.PHARMACIST]: "Pharmacist",
  [UserRole.LABORATORY_TECHNICIAN]: "Laboratory Technician",
};

const ROLE_ACCENT_TOKEN: Record<UserRole, string> = {
  [UserRole.ADMIN]: "var(--role-accent-administrator)",
  [UserRole.DOCTOR]: "var(--role-accent-doctor)",
  [UserRole.RECEPTIONIST]: "var(--role-accent-receptionist)",
  [UserRole.PHARMACIST]: "var(--role-accent-pharmacist)",
  [UserRole.LABORATORY_TECHNICIAN]: "var(--role-accent-laboratory-technician)",
};

function getRoleLabel(role: string): string {
  return ROLE_LABELS[role as UserRole] ?? role;
}

function isNavItemVisible(
  itemRoles: readonly UserRole[],
  userRole: UserRole
): boolean {
  if (itemRoles.length === 0) return true;
  return itemRoles.includes(userRole);
}

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/dashboard/patients") {
    return (
      pathname === "/dashboard/patients" ||
      (pathname.startsWith("/dashboard/patients/") &&
        pathname !== "/dashboard/patients/register")
    );
  }
  return pathname.startsWith(href);
}

interface PageMeta {
  title: string;
  section: string;
}

function getPageMeta(pathname: string): PageMeta {
  if (pathname === "/dashboard") {
    return { title: "Dashboard", section: "Overview" };
  }
  if (pathname === "/dashboard/patients/register") {
    return { title: "Register Patient", section: "Patients" };
  }
  if (pathname.endsWith("/edit")) {
    return { title: "Edit Patient Record", section: "Patients" };
  }
  if (pathname.startsWith("/dashboard/patients/")) {
    return { title: "Patient Record", section: "Patients" };
  }
  if (pathname === "/dashboard/patients") {
    return { title: "Patient Search", section: "Patients" };
  }
  if (pathname === "/dashboard/appointments") {
    return { title: "Appointments", section: "Scheduling" };
  }
  if (pathname.startsWith("/dashboard/administration")) {
    return { title: "Administration", section: "Hospital setup" };
  }
  if (pathname.startsWith("/dashboard/pharmacy")) {
    return { title: "Pharmacy", section: "Medication management" };
  }
  if (pathname.startsWith("/dashboard/laboratory")) {
    return { title: "Laboratory", section: "Testing and results" };
  }
  if (pathname.startsWith("/dashboard/billing")) {
    return { title: "Billing", section: "Finance" };
  }
  if (pathname.startsWith("/dashboard/reports/management")) {
    return { title: "Management Reports", section: "Analytics" };
  }
  if (pathname === "/dashboard/reports/patients") {
    return { title: "Patient Report", section: "Reports" };
  }
  return { title: "Workspace", section: "PRMS" };
}

export default function DashboardShell({
  userRole,
  userEmail,
  demoMode,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const mainAreaRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const wasMobileOpen = useRef(false);
  const reducedMotion = useReducedMotion();

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    isNavItemVisible(item.roles, userRole)
  );
  const pageMeta = getPageMeta(pathname);
  const initial = userEmail ? userEmail.charAt(0).toUpperCase() : "U";

  useGSAP(
    () => {
      if (!contentRef.current || reducedMotion) return;
      gsap.fromTo(
        contentRef.current,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.18, ease: "power2.out" }
      );
    },
    { dependencies: [pathname, reducedMotion], scope: contentRef }
  );

  useEffect(() => {
    if (!mobileOpen) return;

    const sidebar = sidebarRef.current;
    const mainArea = mainAreaRef.current;
    const drawer = drawerRef.current;
    const menuTrigger = menuButtonRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousSidebarInert = sidebar?.inert ?? false;
    const previousMainInert = mainArea?.inert ?? false;
    document.body.style.overflow = "hidden";
    if (sidebar) sidebar.inert = true;
    if (mainArea) mainArea.inert = true;

    const focusables = () =>
      drawer?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? [];
    const first = focusables()[0];
    (first ?? drawer)?.focus();

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        drawer?.focus();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === firstItem || !drawer?.contains(document.activeElement))) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && (document.activeElement === lastItem || !drawer?.contains(document.activeElement))) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
      if (sidebar) sidebar.inert = previousSidebarInert;
      if (mainArea) mainArea.inert = previousMainInert;
      if (wasMobileOpen.current) menuTrigger?.focus();
    };
  }, [mobileOpen]);

  useEffect(() => {
    wasMobileOpen.current = mobileOpen;
  }, [mobileOpen]);

  function renderNavList(onNavigate?: () => void) {
    const navigationId = "main";
    return (
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => {
          const sectionItems = visibleNavItems.filter(
            (item) => item.section === section
          );
          if (sectionItems.length === 0) return null;
          return (
            <section key={section} className="mb-4 last:mb-0">
              <p className="mb-2 px-3 text-caption font-semibold uppercase tracking-[0.14em] text-text-muted">
                  {section}
              </p>
              <ul className="space-y-1">
                {sectionItems.map((item) => {
                  const active = isNavActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={[
                          "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                          active
                            ? "bg-surface-subtle font-bold text-brand"
                            : "text-text-secondary hover:bg-surface-subtle hover:text-text-primary",
                        ]
                          .join(" ")
                          .trim()}
                      >
                        {active && (
                          <motion.span
                            layoutId={`nav-active-${navigationId}`}
                            className="absolute inset-y-1 left-0 w-[3px] rounded-r bg-brand"
                            transition={{ duration: reducedMotion ? 0 : 0.18 }}
                          />
                        )}
                        <svg
                            className={`relative h-5 w-5 shrink-0 transition-colors duration-150 ${
                            active
                              ? "text-brand"
                              : "text-text-muted group-hover:text-text-secondary"
                          }`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d={item.icon}
                          />
                        </svg>
                        <span className="relative truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </nav>
    );
  }

  return (
    <DashboardRoleContext.Provider value={userRole}>
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-control focus:bg-surface-raised focus:px-4 focus:py-3 focus:text-text-primary focus:shadow-popover"
      >
        Skip to main content
      </a>
    <div className="flex min-h-screen overflow-x-hidden bg-surface-page">
      {/* Desktop Sidebar */}
      <aside
        ref={sidebarRef}
        className="hidden w-[264px] shrink-0 flex-col border-r border-border-subtle bg-surface-raised lg:fixed lg:inset-y-0 lg:flex"
      >
        <div className="flex h-16 items-center border-b border-border-subtle px-4">
          <Link
            href="/dashboard"
            aria-label="PRMS dashboard"
            className="flex items-center gap-2.5 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <Logo />
          </Link>
        </div>

        <div className="flex border-b border-border-subtle px-4 py-3">
          <span
            className="mr-2 block w-1 shrink-0 rounded-full"
            style={{ backgroundColor: ROLE_ACCENT_TOKEN[userRole] }}
            aria-hidden="true"
          />
          <Badge variant="neutral">
            {getRoleLabel(userRole)}
          </Badge>
        </div>

        {renderNavList()}

        <div className="mt-auto border-t border-border-subtle p-3">
          <div
            className="flex items-center gap-3 rounded-container bg-surface-page p-2.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-caption font-semibold text-brand">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-caption font-medium text-text-primary">{userEmail}</p>
              <p className="text-caption text-text-muted">{getRoleLabel(userRole)}</p>
            </div>
          </div>
          <LogoutButton
            className="mt-2 w-full justify-start"
          />
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            id="mobile-navigation-drawer"
          >
            <motion.div
              className="fixed inset-0 bg-text-primary/50"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              ref={drawerRef}
              tabIndex={-1}
              initial={reducedMotion ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reducedMotion ? undefined : { x: "-100%" }}
              transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
              className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-surface-raised shadow-popover outline-none"
            >
            <div className="flex h-16 items-center justify-between border-b border-border-subtle px-5">
              <div className="flex items-center gap-2.5">
                <Logo />
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-control p-1.5 text-text-muted hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="flex border-b border-border-subtle px-4 py-3">
              <span className="mr-2 block w-1 shrink-0 rounded-full" style={{ backgroundColor: ROLE_ACCENT_TOKEN[userRole] }} aria-hidden="true" />
              <Badge variant="neutral">{getRoleLabel(userRole)}</Badge>
            </div>

        {renderNavList(() => setMobileOpen(false))}

            <div className="mt-auto border-t border-border-subtle p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-caption font-semibold text-brand">
                  {initial}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-caption font-semibold text-text-primary">
                    {userEmail}
                  </p>
                  <p className="text-caption text-text-muted">
                    {getRoleLabel(userRole)}
                  </p>
                </div>
              </div>
              <LogoutButton
                className="w-full justify-center border border-border-subtle bg-surface-subtle"
                onLogoutStart={() => setMobileOpen(false)}
              />
            </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div ref={mainAreaRef} className="flex min-w-0 flex-1 flex-col lg:ml-[264px]">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border-subtle bg-surface-raised px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-drawer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-control border border-border-subtle text-text-secondary transition-colors duration-150 hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring lg:hidden"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>

            <Link href="/dashboard" className="lg:hidden" aria-label="PRMS dashboard">
              <Logo />
            </Link>

            <p className="hidden min-w-0 truncate text-caption text-text-muted lg:block">{pageMeta.section}</p>
          </div>

          <div className="flex items-center gap-3">
            <Badge
              variant="neutral"
              dot
              className="hidden sm:inline-flex"
            >
              {getRoleLabel(userRole)}
            </Badge>

            <Dropdown
              menuLabel="User account menu"
              trigger={(isOpen) => (
                <div className="flex items-center gap-2 rounded-control border border-border-subtle bg-surface-raised px-2.5 py-1.5 text-left transition-colors duration-150 hover:bg-surface-subtle">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-subtle text-caption font-semibold text-brand">
                    {initial}
                  </div>
                  <div className="hidden text-left md:block">
                    <p className="max-w-[150px] truncate text-caption font-medium text-text-primary">
                      {userEmail}
                    </p>
                  </div>
                  <svg
                    className={`h-4 w-4 text-text-muted transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
              )}
            >
              {(close) => (
                <div>
                  <div className="border-b border-border-subtle px-4 py-2.5">
                    <p className="truncate text-caption font-semibold text-text-primary">
                      {userEmail}
                    </p>
                    <p className="mt-0.5 text-caption text-text-muted">
                      Signed in as {getRoleLabel(userRole)}
                    </p>
                  </div>
                  <div className="py-1">
                    <LogoutButton
                      role="menuitem"
                      onLogoutStart={close}
                      className="w-full rounded-none px-4 py-2 text-left text-status-danger-fg hover:bg-status-danger-bg"
                    />
                  </div>
                </div>
              )}
            </Dropdown>
          </div>
        </header>

        {demoMode && <DemoWarningBanner />}

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div ref={contentRef} className="mx-auto max-w-6xl">
            <PageHeader title={pageMeta.title} className="mb-6" />
            {children}
          </div>
        </main>
      </div>
    </div>
    </>
    </DashboardRoleContext.Provider>
  );
}
