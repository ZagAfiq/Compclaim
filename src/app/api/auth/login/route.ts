import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { authenticateUser, recordLoginAudit } from "@/lib/db";
import { loginSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const user = await authenticateUser(parsed.email, parsed.password);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password, or account is deactivated." },
        { status: 401 }
      );
    }

    const token = signSessionToken(user.id, user.role);
    await recordLoginAudit(user);

    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
