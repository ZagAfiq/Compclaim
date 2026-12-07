import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getAvailableYears, getDashboardData } from "@/lib/db";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const yearParam = req.nextUrl.searchParams.get("year");
    const years = await getAvailableYears();
    const year = yearParam
      ? Number(yearParam)
      : years[0] ?? new Date().getFullYear();
    const data = await getDashboardData(year, user);
    return NextResponse.json({ ...data, years });
  } catch (err) {
    return handleApiError(err);
  }
}
