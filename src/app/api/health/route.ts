import { NextResponse } from "next/server";
import { pingMongoDb } from "@/lib/db";

export async function GET() {
  try {
    const result = await pingMongoDb();
    return NextResponse.json({
      status: "ok",
      database: "mongodb_atlas",
      dbName: result.dbName,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        database: "mongodb_atlas",
        error: err instanceof Error ? err.message : "Database connection failed",
      },
      { status: 500 }
    );
  }
}
