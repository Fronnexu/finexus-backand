// /api/public/incomes — tolerante a nomes de coluna de data
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import {
  okJson,
  errJson,
  guard,
  handleOptions,
  getMonthBounds,
  checkRateLimit,
  SHORT_CDN_CACHE,
} from '../_utils';

export async function OPTIONS(req) {
  return handleOptions(req);
}

// tenta consultar usando várias colunas de data e normaliza para `when`
async function fetchByDateColumn(supabase, table, userId, start, end) {
  const candidates = ['when', 'date', 'created_at', 'happened_at'];
  let lastErr = null;

  for (const col of candidates) {
    try {
      let q = supabase
        .from(table)
        .select(`id,title,amount,${col}`)
        .gte(col, start)
        .lte(col, end)
        .order(col, { ascending: false });
      if (userId) q = q.eq('user_id', userId);

      const { data, error } = await q;
      if (error) {
        lastErr = error;
        continue;
      }

      // normaliza: garante campo `when`
      const list = (data || []).map((r) => ({ ...r, when: r[col] }));
      return { list, _columnUsed: col };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('No valid date column found');
}

export async function GET(req) {
  const g = guard(req);
  if (!g.ok) return errJson(g.msg, g.status, {}, req);

  const rl = checkRateLimit(req, 'incomes');
  if (rl.limited)
    return errJson('rate_limited', 429, { headers: rl.headers }, req);

  const supabase = getSupabaseAdmin();
  const { start, end } = getMonthBounds();

  try {
    const { list, _columnUsed } = await fetchByDateColumn(
      supabase,
      'incomes',
      g.userId,
      start,
      end,
    );

    const total = list.reduce((s, r) => s + Number(r.amount || 0), 0);
    const topIncome = list.reduce(
      (max, r) => (Number(r.amount) > Number(max.amount) ? r : max),
      { amount: 0 },
    );

    return okJson(
      {
        meta: {
          generatedAt: new Date().toISOString(),
          user: g.userId || null,
          month: { start, end },
          dateColumn: _columnUsed, // para você ver qual coluna foi usada
        },
        latest: list,
        topIncome,
        total,
        count: list.length,
      },
      { headers: rl.headers, cacheControl: SHORT_CDN_CACHE },
      req,
    );
  } catch (e) {
    console.error('[incomes] error:', e?.message || e);
    return errJson(String(e?.message || e), 500, { headers: rl.headers }, req);
  }
}
