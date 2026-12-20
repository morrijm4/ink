import { z } from "zod";
import {
  loginDelayMs,
  recordLoginFailure,
  recordLoginSuccess,
  sessionCookie,
  sleep,
  verifyPassword,
} from "../server/src/auth.js";
import { json } from "../server/src/http.js";

const loginInput = z.object({ password: z.string().min(1).max(1024) });

export async function POST(request: Request) {
  // Same-origin check (CSRF / login CSRF defense in depth).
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

  let password: string;
  try {
    password = loginInput.parse(await request.json()).password;
  } catch {
    await sleep(await loginDelayMs(request));
    return json({ error: "Couldn't sign in." }, 401);
  }

  let ok = false;
  try {
    ok = await verifyPassword(password);
  } catch (err) {
    console.error(err);
    await sleep(await loginDelayMs(request));
    return json({ error: "Couldn't sign in." }, 500);
  }

  if (!ok) {
    await recordLoginFailure(request);
    await sleep(await loginDelayMs(request));
    // Generic error: no hint about what was wrong.
    return json({ error: "Couldn't sign in." }, 401);
  }

  await recordLoginSuccess(request);
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(request) });
}
