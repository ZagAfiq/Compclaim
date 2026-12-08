import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAME = "compclaim_session";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname === "/login" ||
    pathname.startsWith("/api/auth/login") ||
    pathname.startsWith("/api/auth/logout") ||
    pathname.startsWith("/api/health")
  ) {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return res;
  }

  // Fast gate on protected pages when session cookie is absent (e.g. after logout or Back button)
  if (!pathname.startsWith("/api/")) {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      const loginUrl = new URL("/login", req.url);
      const redirectRes = NextResponse.redirect(loginUrl);
      redirectRes.headers.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
      );
      return redirectRes;
    }
  }

  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
