// @ts-nocheck
// Promemoria sul telefono: alle 18 gli ordini di domani, alle 7 quelli di oggi.
// Lo chiama l'orologio del database (pg_cron, vedi supabase/promemoria.sql).
// Da incollare in Supabase > Edge Functions > Deploy a new function > Via Editor,
// nome "promemoria", poi in Details spegnere "Verify JWT" (il controllo lo fa il codice qui sotto).
// Non usa librerie esterne: firma e cifra l'avviso con la crittografia del browser (Web Push).

const URL_DB = (globalThis.Deno ? Deno.env.get("SUPABASE_URL") : process.env.SUPABASE_URL) || "";
const CHIAVE_DB = (globalThis.Deno ? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") : process.env.SUPABASE_SERVICE_ROLE_KEY) || "";
const SITO = "https://lcanali0.github.io/ordini-laboratorio/";

const enc = new TextEncoder();
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const daB64u = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); const r = atob(s + "===".slice((s.length + 3) % 4)); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
const unisci = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(chiave, dati) {
  const k = await crypto.subtle.importKey("raw", chiave, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, dati));
}

// --- database (con la chiave di servizio, che le Edge Functions hanno già) ---
async function db(path, init = {}) {
  const r = await fetch(URL_DB + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: CHIAVE_DB, ...(CHIAVE_DB.startsWith("eyJ") ? { Authorization: "Bearer " + CHIAVE_DB } : {}), "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(path.split("?")[0] + ": " + r.status + " " + (await r.text()).slice(0, 200));
  return r.status === 204 || init.method === "DELETE" ? null : r.json().catch(() => null);
}
async function segreti(nomi) {
  const righe = await db(`segreti?select=nome,valore&nome=in.(${nomi.join(",")})`);
  return Object.fromEntries(righe.map((x) => [x.nome, x.valore]));
}

// --- chiavi per gli avvisi (VAPID): si creano da sole la prima volta ---
async function chiaviVapid() {
  const s = await segreti(["vapid_pubblica", "vapid_privata"]);
  if (s.vapid_pubblica && s.vapid_privata) return { pubblica: s.vapid_pubblica, privata: JSON.parse(s.vapid_privata) };
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pubblica = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
  const privata = await crypto.subtle.exportKey("jwk", kp.privateKey);
  await db("segreti", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates" },
    body: JSON.stringify([{ nome: "vapid_pubblica", valore: pubblica }, { nome: "vapid_privata", valore: JSON.stringify(privata) }]),
  });
  return chiaviVapid(); // rilegge: se due partono insieme vince la prima
}

// --- un avviso: firma (RFC 8292) e cifratura aes128gcm (RFC 8291) ---
export async function mandaAvviso(iscrizione, testo, vapid, ttl = 6 * 3600) {
  const dest = new URL(iscrizione.endpoint);
  const intestazione = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = b64u(enc.encode(JSON.stringify({ aud: dest.origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITO })));
  const kFirma = await crypto.subtle.importKey("jwk", vapid.privata, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const firma = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kFirma, enc.encode(intestazione + "." + corpo)));

  const uaPub = daB64u(iscrizione.keys.p256dh), auth = daB64u(iscrizione.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const condiviso = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const prkKey = await hmac(auth, condiviso);
  const ikm = await hmac(prkKey, unisci(enc.encode("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(sale, ikm);
  const cek = (await hmac(prk, unisci(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, unisci(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const kAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrato = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, kAes, unisci(enc.encode(testo), new Uint8Array([2]))));
  const body = unisci(sale, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPub.length]), asPub, cifrato);

  return fetch(iscrizione.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${intestazione}.${corpo}.${firma}, k=${vapid.pubblica}`,
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl), Urgency: "high",
    },
    body,
  });
}

// --- giorni di chiusura: lunedì e festivi (la domenica si lavora solo la mattina) ---
function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(Date.UTC(anno, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1));
}
export function chiuso(iso) {
  const g = new Date(iso + "T12:00:00Z");
  if (g.getUTCDay() === 1) return true;
  if (["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26"].includes(iso.slice(5))) return true;
  const pq = pasqua(g.getUTCFullYear());
  return iso === pq.toISOString().slice(0, 10) || iso === new Date(pq.getTime() + 86400000).toISOString().slice(0, 10);
}
const giornoLungo = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

// --- il promemoria ---
export async function promemoria(quando, prova = false) {
  const oggi = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
  const d = new Date(oggi + "T12:00:00Z");
  if (quando === "sera") d.setUTCDate(d.getUTCDate() + 1);
  const giorno = d.toISOString().slice(0, 10);
  const quale = quando === "sera" ? "domani" : "oggi";
  // domenica pomeriggio il laboratorio è chiuso: niente avviso delle 18
  if (quando === "sera" && new Date(oggi + "T12:00:00Z").getUTCDay() === 0 && !prova) return { inviati: 0, nota: "domenica sera chiuso" };

  const neg = await db("docs?select=data&coll=eq.impostazioni&id=eq.negozio");
  const reparti = (neg[0] && neg[0].data && neg[0].data.reparti) || [];
  const ordini = (await db("docs?select=data&coll=eq.ordini&data->>data=eq." + giorno)).map((x) => x.data)
    .filter((o) => o.data === giorno && !o.annullato && !o.consegnato && o.tipo !== "preventivo");
  if (!ordini.length && chiuso(giorno) && !prova) return { inviati: 0, nota: `${quale} chiuso e nessun ordine` };

  const perRep = {};
  for (const o of ordini) for (const r of new Set((o.articoli || []).map((a) => a.reparto))) perRep[r] = (perRep[r] || 0) + 1;
  const nomeRep = (id) => (reparti.find((r) => r.id === id) || { nome: id || "Altro" }).nome;
  const dettaglio = Object.entries(perRep).map(([r, n]) => `${nomeRep(r)} ${n}`).join(", ");
  const n = ordini.length;
  const avviso = JSON.stringify({
    titolo: `${quale === "oggi" ? "Oggi" : "Domani"}, ${giornoLungo(giorno)}: ${n === 0 ? "nessun ordine" : n === 1 ? "1 ordine" : n + " ordini"}`,
    testo: n ? `${dettaglio}. Tocca per vederli.` : "Nell'app non ci sono ordini per questo giorno.",
    tag: `promemoria-${quando}-${giorno}`,
    url: `./?vedi=${quale}`,
  });

  const vapid = await chiaviVapid();
  const iscritti = await db("push_iscrizioni?select=endpoint,dati");
  let inviati = 0;
  for (const s of iscritti) {
    try {
      const r = await mandaAvviso(s.dati, avviso, vapid);
      if (r.ok) inviati++;
      else if (r.status === 404 || r.status === 410) await db("push_iscrizioni?endpoint=eq." + encodeURIComponent(s.endpoint), { method: "DELETE" });
      else console.log("avviso non consegnato:", r.status, (await r.text()).slice(0, 200));
    } catch (e) { console.log("avviso non consegnato:", e.message); }
  }
  return { inviati, dispositivi: iscritti.length, ordini: n };
}

// --- chi chiama: l'orologio del database, con la parola segreta che sta solo nel database ---
export async function gestisci(req) {
  try {
    const { quando, segreto, prova } = await req.json().catch(() => ({}));
    const s = await segreti(["promemoria_segreto"]);
    if (!s.promemoria_segreto || segreto !== s.promemoria_segreto) return new Response("no", { status: 401 });
    if (quando === "chiavi") { await chiaviVapid(); return Response.json({ ok: true }); }
    if (!["sera", "mattina"].includes(quando)) return new Response("quando?", { status: 400 });
    return Response.json(await promemoria(quando, !!prova));
  } catch (e) {
    console.log(e);
    return new Response(String(e.message || e), { status: 500 });
  }
}
if (globalThis.Deno) Deno.serve(gestisci);
