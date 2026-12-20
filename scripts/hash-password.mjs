#!/usr/bin/env node
/**
 * Generate an Argon2id PHC hash for APP_PASSWORD_HASH.
 *
 * Usage:
 *   bun run hash-password          (prompts, input hidden)
 *   printf '%s' "$PASSWORD" | node scripts/hash-password.mjs
 *
 * Parameters: Argon2id v=19, m=65536 KiB, t=3, p=1, 16-byte random salt,
 * 32-byte tag — stronger than the OWASP minimum (m=19456, t=2, p=1).
 * The output is a standard PHC string; paste it into Vercel as the
 * APP_PASSWORD_HASH environment variable. Never commit it.
 */
import { randomBytes } from "node:crypto";
import { argon2id } from "hash-wasm";

async function readPassword() {
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
  }
  process.stderr.write("Password: ");
  process.stdin.setRawMode(true);
  return new Promise((resolve) => {
    let value = "";
    process.stdin.on("data", (chunk) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          process.stdin.setRawMode(false);
          process.stderr.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f") value = value.slice(0, -1);
        else value += ch;
      }
    });
  });
}

const password = await readPassword();
if (!password) {
  console.error("No password given.");
  process.exit(1);
}

const hash = await argon2id({
  password,
  salt: randomBytes(16),
  parallelism: 1,
  iterations: 3,
  memorySize: 65536,
  hashLength: 32,
  outputType: "encoded",
});
console.log(hash);
