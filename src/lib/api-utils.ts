import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { DomainError } from "./errors";

export function parsePositiveIntId(raw: string, label = "ID"): number {
  if (!/^\d+$/.test(raw)) {
    throw new DomainError(`Invalid ${label}. Must be a positive integer.`, 400, "INVALID_ID");
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new DomainError(`Invalid ${label}. Must be a positive integer.`, 400, "INVALID_ID");
  }
  return parsed;
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof DomainError) {
    return NextResponse.json(
      {
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.canDeactivate ? { canDeactivate: true } : {}),
      },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    return NextResponse.json(
      {
        error: first
          ? `${first.path.join(".")}: ${first.message}`
          : "Validation error",
        details: err.errors,
      },
      { status: 400 }
    );
  }
  if (err instanceof Error) {
    const msg = err.message || "Unexpected error";
    if (msg.includes("UNIQUE constraint failed")) {
      return NextResponse.json(
        { error: "A record with that unique value already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
