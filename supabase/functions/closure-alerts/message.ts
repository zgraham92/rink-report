// The words of an alert. One alert covers everything new at a person's rinks, so a storm that closes ten of
// them is one notification, not ten.

export type Closure = { id: string; part?: string; closed: boolean; reason?: string | null; note?: string | null };
export type Rink = { id: string; name: string; type?: string };

const cut = (s: string, n: number) => s.length > n ? s.slice(0, n - 1).trimEnd() + "\u2026" : s;

function names(list: Closure[], rinks: Map<string, Rink>): string {
  const all = [...new Set(list.map((c) => rinks.get(c.id)!.name))];
  return all.length > 4 ? `${all.slice(0, 4).join(", ")} and ${all.length - 4} more` : all.join(", ");
}

// Null when none of the rinks are in the app any more.
export function message(alerts: Closure[], rinks: Map<string, Rink>) {
  const known = alerts.filter((c) => rinks.has(c.id));
  if (!known.length) return null;
  const count = new Set(known.map((c) => c.id)).size;
  if (known.length === 1) {
    const c = known[0], r = rinks.get(c.id)!;
    // Name the part ("Skating trail closed") where the rink page does: the place has more than one kind of ice.
    const part = (r.type === "both" || c.part === "Skating trail") && c.part ? c.part : "";
    const why = [c.reason, c.note].filter(Boolean).join(". ").replace(/\.\./g, ".");
    return {
      title: cut(r.name, 60) + (c.closed ? (part ? `: ${part.toLowerCase()} closed` : " is closed") : ": City notice"),
      body: cut((!c.closed && part ? part + ": " : "") + (why || (c.closed ? "The City has marked it closed." : "Tap to see the notice.")), 180),
      url: "#rink-" + encodeURIComponent(c.id),
    };
  }
  const shut = known.filter((c) => c.closed), notes = known.filter((c) => !c.closed);
  return {
    title: count === 1 ? cut(rinks.get(known[0].id)!.name, 60) + ": City notices" :
      notes.length ? `City alerts at ${count} of your rinks` : `${count} of your rinks are closed`,
    body: count === 1
      ? cut(known.map((c) => `${c.part || "Rink"}${c.closed ? " closed" : ""}${c.reason || c.note ? ": " + (c.reason || c.note) : ""}`).join(". "), 180)
      : [shut.length ? (notes.length ? "Closed: " : "") + names(shut, rinks) : "", notes.length ? "Notices: " + names(notes, rinks) : ""].filter(Boolean).join(". "),
    url: count === 1 ? "#rink-" + encodeURIComponent(known[0].id) : "#home",
  };
}
