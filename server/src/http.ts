import { z } from "zod";
import { isAuthenticated } from "./auth.js";
import { NotFoundError } from "./service.js";

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

export function unauthorized() {
  return json({ error: "Unauthorized" }, 401);
}

/** Returns an error Response, or null when the request may proceed. */
export function requireAuth(request: Request): Response | null {
  if (!isAuthenticated(request)) return unauthorized();
  // CSRF defense in depth on top of SameSite=Lax: state-changing requests
  // with an Origin header must come from this origin.
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).host !== new URL(request.url).host) {
          return json({ error: "Forbidden" }, 403);
        }
      } catch {
        return json({ error: "Forbidden" }, 403);
      }
    }
  }
  return null;
}

export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new z.ZodError([]);
  }
  return schema.parse(raw);
}

export function handleError(err: unknown): Response {
  if (err instanceof z.ZodError) {
    return json({ error: "Invalid request" }, 400);
  }
  if (err instanceof NotFoundError) {
    return json({ error: err.message }, 404);
  }
  console.error(err);
  return json({ error: "Something went wrong" }, 500);
}
