"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Calculator,
  CalendarRange,
  Cpu,
  FileSpreadsheet,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Upload,
  Users,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import type { UserProfile } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/components", label: "Components", icon: Cpu },
  { href: "/allocations", label: "Yearly Allocations", icon: Layers },
  { href: "/calculator", label: "Claim Calculator", icon: Calculator },
  { href: "/monthly-claims", label: "Monthly Claims", icon: CalendarRange },
  { href: "/history", label: "Claim History", icon: History },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/import", label: "Import Data", icon: Upload, adminOnly: true },
  { href: "/users", label: "User Management", icon: Users, adminOnly: true },
  { href: "/settings", label: "Settings & Audit", icon: Settings, adminOnly: true },
];

export function AppShell({
  user,
  title,
  subtitle,
  actions,
  children,
}: {
  user: UserProfile;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || user.role === "admin"
  );

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setLogoutError(
          data.error || "Sign out failed. Your session may still be active."
        );
        return;
      }
      window.location.assign("/login");
    } catch {
      setLogoutError(
        "Network error while signing out. Please check your connection and try again."
      );
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-100">
      <div className="flex items-center gap-3 border-b border-navy-800 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-600 text-white shadow-inner">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-wider text-white">
            COMPCLAIM
          </div>
          <div className="text-[11px] text-navy-200">
            Component Claim System
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-navy-700 text-white shadow-sm"
                  : "text-navy-100/80 hover:bg-navy-800 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-navy-800 p-4">
        <div className="mb-3 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-700 text-xs font-bold text-white">
            {user.full_name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-white">
              {user.full_name}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-navy-200">
              <ShieldCheck className="h-3 w-3" />
              <span className="uppercase">{user.role}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-navy-700 bg-navy-800/70 px-3 py-1.5 text-xs font-medium text-navy-100 hover:bg-navy-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Signing Out..." : "Sign Out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1 text-navy-200 hover:bg-navy-800"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold text-navy-900 sm:text-xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-slate-500">{subtitle}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                aria-label="Sign Out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-navy-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? "Signing Out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {logoutError && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{logoutError}</span>
              </div>
              <button
                type="button"
                onClick={() => setLogoutError(null)}
                className="text-red-500 hover:text-red-700"
              >
                ✕
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
