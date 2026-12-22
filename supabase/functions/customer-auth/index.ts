import { createClient } from '@supabase/supabase-js';
import { customerAuthHandler } from '../_shared/customer-auth.ts';
import { apiKey } from '../_shared/keys.ts';

const env = (k: string) => Deno.env.get(k);
const options = { auth: { persistSession: false, autoRefreshToken: false } };

Deno.serve(
  customerAuthHandler({
    env,
    admin: createClient(env('SUPABASE_URL')!, apiKey(env, 'secret'), options),
    createAnon: () => createClient(env('SUPABASE_URL')!, apiKey(env, 'publishable'), options),
    background: (p) => EdgeRuntime.waitUntil(p),
  }),
);
