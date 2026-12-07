"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Lock, Mail, ShieldCheck } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  function fillCredentials(role: "admin" | "staff") {
    if (role === "admin") {
      setEmail("admin@compclaim.local");
      setPassword("Admin123!");
    } else {
      setEmail("staff@compclaim.local");
      setPassword("Staff123!");
    }
    setError(null);
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-600 shadow-lg">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-wide">COMPCLAIM</h1>
          <p className="mt-1 text-sm text-navy-200">
            Component Claim Management System
          </p>
        </div>

        <Card className="p-6 shadow-2xl">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-navy-900">
              Sign in to your account
            </h2>
            <p className="text-xs text-slate-500">
              Authorized Admin & Staff access with role-based permissions.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Input
                label="Email Address"
                type="email"
                required
                placeholder="name@compclaim.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="relative">
              <Input
                label="Password"
                type="password"
                required
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              <Lock className="h-4 w-4" />
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-navy-700" />
              Quick Demo Credentials
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillCredentials("admin")}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-navy-300 hover:bg-navy-50"
              >
                <div className="font-semibold text-navy-900">Admin Demo</div>
                <div className="truncate text-[11px] text-slate-500">
                  <Mail className="mr-1 inline h-3 w-3" />
                  admin@compclaim.local
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillCredentials("staff")}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-navy-300 hover:bg-navy-50"
              >
                <div className="font-semibold text-navy-900">Staff Demo</div>
                <div className="truncate text-[11px] text-slate-500">
                  <Mail className="mr-1 inline h-3 w-3" />
                  staff@compclaim.local
                </div>
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
