import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { listAuditLogs } from "@/lib/db";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const limit = Number(req.nextUrl.searchParams.get("limit") || 100);
    const logs = await listAuditLogs(limit);
    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}
