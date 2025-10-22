// Utils comuns das rotas públicas
/* eslint-disable no-undef */

// ---------- CORS ----------
export function corsHeaders(req) {
  const list = (process.env.FINEXUS_PUBLIC_ALLOW_ORIGIN || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const origin = req?.headers?.get?.('origin');
  let chosen = '*';
  if (list.includes('*')) chosen = '*';
  else if (origin && list.includes(origin)) chosen = origin;
  else if (list.length > 0) chosen = list[0];

  return {
    'Access-Control-Allow-Origin': chosen,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
  };
}

// ---------- Helpers JSON + cache ----------
export function okJson(payload, extra = {}, req) {
  const cache = extra.cacheControl ?? 'no-store';
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': cache,
    ...corsHeaders(req),
    ...(extra.headers || {}),
  };
  return new Response(JSON.stringify(payload), { status: 200, headers });
}

export function errJson(message, status = 400, extra = {}, req) {
  const headers = {
    'Content-Type': 'application/json',
    ...corsHeaders(req),
    ...(extra.headers || {}),
  };
  return new Response(JSON.stringify({ error: message }), { status, headers });
}

export function handleOptions(req) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

// Limite de cache recomendado para CDN (1 min + SWR 5 min)
export const SHORT_CDN_CACHE =
  'public, s-maxage=60, stale-while-revalidate=300';

// ---------- Rate limit (in-memory por instância) ----------
const RL = globalThis.__finexus_rl || (globalThis.__finexus_rl = new Map());

function ipFrom(req) {
  const h = req.headers;
  return (
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    h.get('x-real-ip') ||
    '0.0.0.0'
  );
}

export function checkRateLimit(req, bucket = 'public') {
  const MAX = Number(process.env.PUBLIC_API_RATE_LIMIT || 60);
  const WIN = Number(process.env.PUBLIC_API_RATE_WINDOW || 60);

  const ip = ipFrom(req);
  const key = `${bucket}:${ip}`;
  const now = Date.now();

  let e = RL.get(key);
  if (!e || now > e.resetAt) e = { count: 0, resetAt: now + WIN * 1000 };
  e.count++;
  RL.set(key, e);

  const remaining = Math.max(0, MAX - e.count);
  const limited = e.count > MAX;

  return {
    limited,
    headers: {
      'X-RateLimit-Limit': String(MAX),
      'X-RateLimit-Remaining': String(remaining),
      'X-RateLimit-Reset': String(Math.floor(e.resetAt / 1000)),
    },
  };
}

// ---------- Guard (API key) ----------
// Aceita múltiplos tokens separados por vírgula.
// Se PUBLIC_READ_API_KEY estiver vazio -> não exige token (dev).
export function guard(req) {
  const url = new URL(req.url);
  const validList = (process.env.PUBLIC_READ_API_KEY || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const provided = (
    req.headers.get('x-api-key') ||
    url.searchParams.get('key') ||
    ''
  ).trim();

  if (validList.length > 0 && !validList.includes(provided)) {
    return { ok: false, status: 401, msg: 'unauthorized' };
  }

  const envUser = (process.env.FINEXUS_PUBLIC_USER_ID || '').trim();
  const userParam = (url.searchParams.get('user') || '').trim();
  const userId = userParam || envUser;

  return { ok: true, userId };
}

// ---------- getMonthBounds (FALTAVA) ----------
// Retorna { start, end } no formato YYYY-MM-DD (UTC) para o mês atual.
export function getMonthBounds(date = new Date()) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const start = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
  return { start, end };
}
