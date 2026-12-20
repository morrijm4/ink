import { isAuthenticated, renewalCookie } from "../server/src/auth.js";
import { json } from "../server/src/http.js";

export async function GET(request: Request) {
  const authenticated = isAuthenticated(request);
  const renewal = authenticated ? renewalCookie(request) : null;
  return json(
    { authenticated },
    200,
    renewal ? { "set-cookie": renewal } : {},
  );
}
