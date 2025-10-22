// /api/public/summary — tolerante a nomes de coluna de data em incomes/expenses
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

      const list = (data || []).map((r) => ({ ...r, when: r[col] }));
      return { list, _columnUsed: col };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error(`No valid date column found in ${table}`);
}

export async function GET(req) {
  const g = guard(req);
  if (!g.ok) return errJson(g.msg, g.status, {}, req);

  const rl = checkRateLimit(req, 'summary');
  if (rl.limited)
    return errJson('rate_limited', 429, { headers: rl.headers }, req);

  const supabase = getSupabaseAdmin();
  const { start, end } = getMonthBounds();

  try {
    const [
      { list: incomes, _columnUsed: incomesCol },
      { list: expenses, _columnUsed: expensesCol },
    ] = await Promise.all([
      fetchByDateColumn(supabase, 'incomes', g.userId, start, end),
      fetchByDateColumn(supabase, 'expenses', g.userId, start, end),
    ]);

    // bills não depende de coluna de data alternativa
    let qb = supabase
      .from('bills')
      .select('id,title,amount,due_date,priority,is_archived')
      .eq('is_archived', false);
    if (g.userId) qb = qb.eq('user_id', g.userId);
    const { data: bills, error: e3 } = await qb;
    if (e3) throw e3;

    const incomeTotal = incomes.reduce((s, r) => s + Number(r.amount || 0), 0);
    const expenseTotal = expenses.reduce(
      (s, r) => s + Number(r.amount || 0),
      0,
    );
    const balance = incomeTotal - expenseTotal;

    return okJson(
      {
        meta: {
          generatedAt: new Date().toISOString(),
          user: g.userId || null,
          month: { start, end },
          dateColumns: { incomes: incomesCol, expenses: expensesCol },
        },
        totals: { incomeTotal, expenseTotal, balance },
        incomes,
        expenses,
        bills: bills || [],
      },
      { headers: rl.headers, cacheControl: SHORT_CDN_CACHE },
      req,
    );
  } catch (e) {
    console.error('[summary] error:', e?.message || e);
    return errJson(String(e?.message || e), 500, { headers: rl.headers }, req);
  }
}
