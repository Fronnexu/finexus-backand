import { createClient } from '@supabase/supabase-js';
let _admin = null;
export function getSupabaseAdmin(){
  if(_admin) return _admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SERVICE_KEY?.trim();
  if(!url) throw new Error('ENV ausente: NEXT_PUBLIC_SUPABASE_URL');
  if(!serviceKey) throw new Error('ENV ausente: SUPABASE_SERVICE_ROLE_KEY');
  _admin = createClient(url, serviceKey, { auth:{ persistSession:false, autoRefreshToken:false }, db:{ schema:'public' }});
  return _admin;
}
