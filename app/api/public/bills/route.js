import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { okJson, errJson, guard, handleOptions, checkRateLimit, SHORT_CDN_CACHE } from '../_utils';
export async function OPTIONS(req){ return handleOptions(req); }
function priorityRank(p='medium'){ const m={high:0,medium:1,low:2}; return m[String(p).toLowerCase()] ?? 1; }
function sortByUrgency(a,b,today){ const ao=a.due_date<today, bo=b.due_date<today; if(ao!==bo) return ao?-1:1; const pr=priorityRank(a.priority)-priorityRank(b.priority); if(pr!==0) return pr; return new Date(a.due_date)-new Date(b.due_date); }
export async function GET(req){
  const g=guard(req); if(!g.ok) return errJson(g.msg,g.status,{},req);
  const rl=checkRateLimit(req,'bills'); if(rl.limited) return errJson('rate_limited',429,{headers:rl.headers},req);
  const supabase=getSupabaseAdmin(); const today=new Date().toISOString().slice(0,10);
  let q=supabase.from('bills').select('id,title,amount,due_date,priority,is_archived').eq('is_archived',false);
  if(g.userId) q=q.eq('user_id',g.userId);
  const { data, error } = await q;
  if(error){ console.error('[bills] error:', error); return errJson(error.message||'db_error',500,{headers:rl.headers},req); }
  const list=data||[]; const sorted=list.slice().sort((a,b)=>sortByUrgency(a,b,today)); const top3=sorted.slice(0,3);
  const base={high:0,medium:0,low:0}, qty={...base}, sum={...base};
  for(const b of list){ const p=String(b.priority||'medium').toLowerCase(); qty[p]=(qty[p]||0)+1; sum[p]=(sum[p]||0)+Number(b.amount||0); }
  return okJson({ meta:{generatedAt:new Date().toISOString(),user:g.userId||null}, urgent:{ total:list.length, top3 }, priority:{ qty, sum } }, { headers:rl.headers, cacheControl:SHORT_CDN_CACHE }, req);
}
