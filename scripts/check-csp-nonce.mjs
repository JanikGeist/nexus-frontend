// Runs after `nuxt build` (npm "postbuild", so in CI and in the image build):
// starts the built server, renders a few pages and fails when a <script>,
// <style> or <link rel="modulepreload"> lacks the nonce from the response's
// Content-Security-Policy. With 'strict-dynamic' a browser blocks such a
// script, and the app never starts (TKT-215: the entry script lost its nonce
// and Chrome showed only the server-rendered header).
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync } from "node:fs";

const SERVER = ".output/server/index.mjs";
const PAGES = ["/", "/login"];
const NEEDS_NONCE =
  /<(script|style)\b[^>]*>|<link\b[^>]*\brel=["']?modulepreload\b[^>]*>/gi;

if (!existsSync(SERVER)) {
  console.error(`check-csp-nonce: ${SERVER} not found, run nuxt build first`);
  process.exit(1);
}

const port = await new Promise((resolve, reject) => {
  const srv = createServer();
  srv.once("error", reject);
  srv.listen(0, "127.0.0.1", () => {
    const { port } = srv.address();
    srv.close(() => resolve(port));
  });
});

const server = spawn(process.execPath, [SERVER], {
  env: {
    ...process.env,
    NODE_ENV: "production",
    HOST: "127.0.0.1",
    PORT: String(port),
  },
  stdio: ["ignore", "inherit", "inherit"],
});
const base = `http://127.0.0.1:${port}`;

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null)
      throw new Error(`server exited with ${server.exitCode}`);
    try {
      await fetch(`${base}/login`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error("server did not start within 10 s");
}

const problems = [];
try {
  await waitForServer();
  for (const path of PAGES) {
    const res = await fetch(base + path, { redirect: "manual" });
    const csp = res.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    if (!nonce) {
      problems.push(
        `${path}: no nonce in Content-Security-Policy (status ${res.status})`,
      );
      continue;
    }
    const html = await res.text();
    let tags = 0;
    for (const [tag] of html.matchAll(NEEDS_NONCE)) {
      tags++;
      if (!tag.includes(`nonce="${nonce}"`))
        problems.push(`${path}: ${tag.slice(0, 160)}`);
    }
    if (!html.includes("<script"))
      problems.push(`${path}: no <script> rendered`);
    console.log(`check-csp-nonce: ${path} ${tags} tags checked`);
  }
} catch (err) {
  problems.push(String(err));
} finally {
  server.kill();
}

if (problems.length) {
  console.error(
    "check-csp-nonce: tags without the CSP nonce:\n  " + problems.join("\n  "),
  );
  process.exit(1);
}
console.log(
  "check-csp-nonce: every script, style and modulepreload carries the nonce",
);
