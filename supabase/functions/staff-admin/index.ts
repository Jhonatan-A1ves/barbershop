import { createClient } from '@supabase/supabase-js';
import { staffAdminHandler } from '../_shared/staff-admin.ts';
import { apiKey } from '../_shared/keys.ts';

const env = (k: string) => Deno.env.get(k);
const options = { auth: { persistSession: false, autoRefreshToken: false } };

Deno.serve(
  staffAdminHandler({
    env,
    admin: createClient(env('SUPABASE_URL')!, apiKey(env, 'secret'), options),
    createCaller: (authorization) =>
      createClient(env('SUPABASE_URL')!, apiKey(env, 'publishable'), {
        ...options,
        global: { headers: { Authorization: authorization } },
      }),
  }),
);
