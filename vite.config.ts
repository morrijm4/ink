import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

/**
 * Local development only: mount the Vercel API route handlers (api/*.ts)
 * as Vite middleware so `bun run dev` serves the full app, API included.
 * On Vercel these files run as serverless functions and this plugin does
 * nothing.
 */
function apiDevPlugin(): Plugin {
  const routes: Record<string, string> = {
    "/api/plants": "/api/plants.ts",
    "/api/waterings": "/api/waterings.ts",
    "/api/login": "/api/login.ts",
    "/api/logout": "/api/logout.ts",
    "/api/session": "/api/session.ts",
  };
  const mount = (server: {
    middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void };
    ssrLoadModule: (url: string) => Promise<Record<string, unknown>>;
  }) => {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      const modulePath = routes[url.pathname];
      if (!modulePath) return next();
      (async () => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const body = Buffer.concat(chunks);
        const request = new Request(`http://${req.headers.host ?? "localhost"}${req.url}`, {
          method: req.method,
          headers: req.headers as Record<string, string>,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
        });
        const mod = await server.ssrLoadModule(resolve(import.meta.dirname, `.${modulePath}`));
        const handler = mod[req.method ?? "GET"] as
          | ((r: Request) => Promise<Response>)
          | undefined;
        if (!handler) {
          res.statusCode = 405;
          res.end();
          return;
        }
        const response = await handler(request);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      })().catch((err) => {
        console.error(err);
        res.statusCode = 500;
        res.end(JSON.stringify({ error: "Something went wrong" }));
      });
    });
  };
  return {
    name: "ink-api-dev",
    configureServer: mount,
  };
}

export default defineConfig({
  root: "client",
  plugins: [react(), tailwindcss(), apiDevPlugin()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
});
