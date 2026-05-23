export type ApiErrorBody = {
  code: string;
  message: string;
  details?: unknown;
};

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = "ApiClientError";
    this.code = body.code;
    this.status = status;
    this.details = body.details;
  }
}

type ListMeta = { total: number; page: number; pageSize: number };

async function parseJson<T>(res: Response): Promise<T> {
  const json = (await res.json()) as {
    data?: T;
    meta?: ListMeta;
    error?: ApiErrorBody;
  };
  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      json.error ?? { code: "UNKNOWN", message: res.statusText },
    );
  }
  return json as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: "include" });
  const json = await parseJson<{ data: T }>(res);
  return json.data as T;
}

export async function apiList<T>(
  path: string,
): Promise<{ data: T[]; meta: ListMeta }> {
  const res = await fetch(path, { credentials: "include" });
  const json = await parseJson<{ data: T[]; meta: ListMeta }>(res);
  return { data: json.data ?? [], meta: json.meta! };
}

export async function apiMutate<T>(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "include",
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await parseJson<{ data: T }>(res);
  return json.data as T;
}
