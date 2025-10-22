import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { okJson, errJson, guard, handleOptions } from '../_utils';

export async function OPTIONS(req) {
  return handleOptions(req);
}

export async function GET(req) {
  const g = guard(req);
  if (!g.ok) return errJson(g.msg, g.status, {}, req);

  let supa;
  try {
    supa = getSupabaseAdmin();
  } catch (e) {
    return errJson(`env_error: ${e.message}`, 500, {}, req);
  }

  async function check(name) {
    try {
      let q = supa.from(name).select('*', { count: 'exact', head: true });
      if (g.userId) q = q.eq('user_id', g.userId);
      const { error, count } = await q;
      return {
        table: name,
        ok: !error,
        count: count ?? 0,
        error: error?.message || null,
      };
    } catch (e) {
      return {
        table: name,
        ok: false,
        count: 0,
        error: String(e.message || e),
      };
    }
  }

  const results = await Promise.all(
    ['bills', 'incomes', 'expenses'].map(check),
  );

  return okJson(
    {
      env: {
        urlSet: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
        serviceRoleSet: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      },
      checks: results,
      now: new Date().toISOString(),
    },
    {},
    req,
  );
}
