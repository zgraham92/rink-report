// Sends one notification to one phone, the way browsers expect it: the message is locked for that phone
// (RFC 8291) and signed with our key (RFC 8292). Uses only what the runtime has built in.

export type Phone = { endpoint: string; p256dh: string; auth: string };
export type Signing = { pub: string; key: JsonWebKey };
type Bytes = Uint8Array<ArrayBuffer>;

const text = (s: string) => new TextEncoder().encode(s) as Bytes;
const EC = { name: "ECDH", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", namedCurve: "P-256" };

export function b64(bytes: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64(s: string): Bytes {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)) as Bytes;
}
function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function newSigning(): Promise<Signing> {
  const pair = await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]) as CryptoKeyPair;
  return { pub: b64(await crypto.subtle.exportKey("raw", pair.publicKey)), key: await crypto.subtle.exportKey("jwk", pair.privateKey) };
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, size: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, size * 8));
}

export async function lock(phone: Phone, message: string): Promise<Bytes> {
  const theirs = unb64(phone.p256dh);
  const pair = await crypto.subtle.generateKey(EC, true, ["deriveBits"]) as CryptoKeyPair;
  const ours = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const their = await crypto.subtle.importKey("raw", theirs, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: their }, pair.privateKey, 256));
  const secret = await hkdf(unb64(phone.auth), shared, join(text("WebPush: info\0"), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, secret, text("Content-Encoding: aes128gcm\0"), 16);
  const iv = await hkdf(salt, secret, text("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(text(message), new Uint8Array([2]))));
  // Salt, record size (4096), length of our key, our key, then the message.
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

export async function signature(endpoint: string, signing: Signing, contact: string): Promise<string> {
  const part = (o: unknown) => b64(text(JSON.stringify(o)));
  const claim = part({ typ: "JWT", alg: "ES256" }) + "." +
    part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact });
  const key = await crypto.subtle.importKey("jwk", signing.key, SIGN, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(claim));
  return `vapid t=${claim}.${b64(sig)}, k=${signing.pub}`;
}

// Returns the notification service's answer: 201 is sent; 404 and 410 mean the phone turned alerts off.
export async function send(phone: Phone, message: string, signing: Signing, contact: string): Promise<number> {
  for (let tries = 0; ; tries++) {
    const res = await fetch(phone.endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: await signature(phone.endpoint, signing, contact),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "43200", // a phone that is off gets it if it comes back within 12 hours
        Urgency: "high",
      },
      body: await lock(phone, message),
    });
    await res.body?.cancel();
    if ((res.status !== 429 && res.status < 500) || tries) return res.status;
    await new Promise((r) => setTimeout(r, 2000));
  }
}
