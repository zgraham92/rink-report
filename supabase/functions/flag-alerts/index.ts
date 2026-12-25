// Skate Scout: emails support@gappworks.ca when posts have been flagged, or their writers blocked, since the last email.
// The publish workflow calls it about every half hour. Anyone can call it: it takes nothing from the caller, says nothing
// about the posts, and sends nothing when there is nothing new. Deploy it with JWT checking off (verify_jwt = false).
// It needs two secrets (Supabase dashboard > Edge Functions > Secrets), never kept in this repository:
//   BREVO_API_KEY  from Brevo, the service that already sends our sign-in emails
//   ALERT_FROM     an address Brevo lets us send from

const TO = "support@gappworks.ca";

const secret = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default as string | undefined;
const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

async function flagAlerts(sent?: string): Promise<{ at: string; posts: number }> {
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: secret || legacy };
  if (!secret) headers.Authorization = "Bearer " + legacy;
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/flag_alerts`, { method: "POST", headers, body: JSON.stringify({ p_sent: sent ?? null }) });
  if (!res.ok) throw new Error(`flag_alerts: ${res.status} ${await res.text()}`);
  return await res.json();
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  try {
    const key = Deno.env.get("BREVO_API_KEY"), from = Deno.env.get("ALERT_FROM");
    if (!key || !from) throw new Error("BREVO_API_KEY or ALERT_FROM is not set");
    const { at, posts } = await flagAlerts();
    if (!posts) return Response.json({ sent: false });
    const what = posts === 1 ? "1 post was" : `${posts} posts were`;
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: "Skate Scout", email: from },
        to: [{ email: TO }],
        subject: `Skate Scout: ${what} flagged or blocked`,
        textContent: `${what} flagged or blocked since the last email.\n\nPlease check within 24 hours: open Skate Scout, tap your profile button, then "Review reports and reviews".`,
      }),
    });
    if (!res.ok) throw new Error(`Brevo: ${res.status} ${await res.text()}`);
    await flagAlerts(at); // only now, so a failed email is tried again next time
    return Response.json({ sent: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "That didn't work." }, { status: 500 });
  }
});
