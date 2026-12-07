import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getAvailableYears, getMonthlyClaimsSummary } from "@/lib/db";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const sp = req.nextUrl.searchParams;
    const year = sp.get("year")
      ? Number(sp.get("year"))
      : new Date().getFullYear();
    const monthParam = sp.get("month");
    const month =
      monthParam && monthParam !== "all" ? Number(monthParam) : null;

    const [summary, years] = await Promise.all([
      getMonthlyClaimsSummary(year, month, user),
      getAvailableYears(),
    ]);
    return NextResponse.json({
      year,
      month,
      summary,
      years,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
