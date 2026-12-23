// Rink Report: tells phones when a saved rink closes or gets a City notice.
//   GET   gives the app the public key it needs to turn alerts on.
//   POST  reads the live site's closures.json and sends what is new. The publish workflow calls it after every publish.
// Anyone can call either one, so no password is needed in GitHub: it takes nothing from the caller, reads only our own
// site, and claim_closure_alerts() (supabase/11_closure_alerts.sql) makes sure nothing is sent twice.
// Deploy it with JWT checking off (verify_jwt = false).

import { type Closure, message, type Rink } from "./message.ts";
import { newSigning, type Phone, send, type Signing } from "./push.ts";

const SITE = "https://zgraham92.github.io/rink-report/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };

const secret = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default as string | undefined;
const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

async function rpc<T>(name: string, args: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: secret || legacy };
  if (!secret) headers.Authorization = "Bearer " + legacy;
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args) });
  const body = await res.text();
  if (!res.ok) throw new Error(`${name}: ${res.status} ${body}`);
  return (body ? JSON.parse(body) : null) as T;
}

async function getSigning(): Promise<Signing> {
  return await rpc<Signing | null>("closure_alert_signing", {}) ?? await rpc<Signing>("closure_alert_signing", { p_new: await newSigning() });
}

// The time on the end skips any stored copy, so this sees what was just published.
async function site<T>(path: string): Promise<T> {
  const res = await fetch(`${SITE}${path}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return await res.json();
}

async function run() {
  const signing = await getSigning();
  const list = await site<{ generated: string; closures: Closure[] }>("data/closures.json");
  const todo = await rpc<(Phone & { alerts: Closure[] })[]>("claim_closure_alerts", { p_generated: list.generated, p_closures: list.closures });
  const out = { list: list.generated, sent: 0, gone: 0, failed: 0 };
  if (!todo.length) return out;
  const rinks = new Map((await site<{ rinks: Rink[] }>("data/rinks.json")).rinks.map((r) => [String(r.id), r]));
  for (let i = 0; i < todo.length; i += 50) {
    await Promise.all(todo.slice(i, i + 50).map(async (p) => {
      const m = message(p.alerts, rinks);
      if (!m) return;
      try {
        const status = await send(p, JSON.stringify(m), signing, SITE);
        if (status === 404 || status === 410) {
          await rpc("stop_closure_alerts", { p_endpoint: p.endpoint });
          out.gone++;
        } else if (status < 300) out.sent++;
        else { out.failed++; console.error("Alert refused:", new URL(p.endpoint).host, status); }
      } catch (err) {
        out.failed++;
        console.error("Alert not sent:", new URL(p.endpoint).host, String(err));
      }
    }));
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (req.method === "GET") return Response.json({ key: (await getSigning()).pub }, { headers: CORS });
    if (req.method === "POST") return Response.json(await run(), { headers: CORS });
    return new Response(null, { status: 405, headers: CORS });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "That didn't work. Try again." }, { status: 500, headers: CORS });
  }
});
