import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getSessionUser } from "@/lib/auth";
import { recordLogoutAudit } from "@/lib/db";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (user) {
      await recordLogoutAudit(user);
    }
  } catch {
    // Still clear cookie even if audit lookup fails
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return res;
}
