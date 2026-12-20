import { clearSessionCookie } from "../server/src/auth";
import { json, requireAuth } from "../server/src/http";

export async function POST(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(request) });
}
