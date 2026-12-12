// Money Pot: lettura/scrittura riservata al solo proprietario (login Google).
import { get, put } from '@vercel/blob';

const GOOGLE_CLIENT_ID = 'INSERISCI_CLIENT_ID.apps.googleusercontent.com';
const OWNER_EMAIL = 'fabioleonardi22@gmail.com';
const PATHNAME = 'moneypot/data.json';

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  });

async function isOwner(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  try {
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token));
    if (!r.ok) return false;
    const t = await r.json();
    return (
      t.aud === GOOGLE_CLIENT_ID &&
      String(t.email_verified) === 'true' &&
      String(t.email || '').toLowerCase() === OWNER_EMAIL &&
      Number(t.exp) * 1000 > Date.now()
    );
  } catch {
    return false;
  }
}

const clean = (v, max) => String(v ?? '').slice(0, max);

export default async function handler(request) {
  if (!(await isOwner(request))) return json({ error: 'Accesso negato' }, 401);

  if (request.method === 'GET') {
    const res = await get(PATHNAME, { access: 'private', useCache: false }).catch(() => null);
    if (!res || res.statusCode !== 200) return json({ rows: [], currency: 'EUR' });
    const text = await new Response(res.stream).text();
    return json(JSON.parse(text));
  }

  if (request.method === 'PUT' || request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return json({ error: 'JSON non valido' }, 400); }
    if (!Array.isArray(body.rows) || body.rows.length > 500) return json({ error: 'Dati non validi' }, 400);
    const data = {
      currency: body.currency === 'COP' ? 'COP' : 'EUR',
      rows: body.rows.map((r) => ({
        d: clean(r.d, 20), i: clean(r.i, 20), e: clean(r.e, 20), t: clean(r.t, 500),
      })),
      updated: new Date().toISOString(),
    };
    await put(PATHNAME, JSON.stringify(data), {
      access: 'private',
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: 'application/json',
    });
    return json({ ok: true, updated: data.updated });
  }

  return json({ error: 'Metodo non supportato' }, 405);
}
