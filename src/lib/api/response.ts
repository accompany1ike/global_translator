import { NextResponse } from "next/server";
import { ApiError } from "./errors";

export function jsonData<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function jsonList<T>(
  data: T[],
  meta: { total: number; page: number; pageSize: number },
  status = 200,
) {
  return NextResponse.json({ data, meta }, { status });
}

export function jsonError(error: ApiError) {
  return NextResponse.json(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    },
    { status: error.status },
  );
}

export function handleRouteError(err: unknown) {
  if (err instanceof ApiError) return jsonError(err);
  console.error(err);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    },
    { status: 500 },
  );
}
