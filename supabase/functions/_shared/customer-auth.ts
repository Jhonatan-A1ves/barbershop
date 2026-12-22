import type { SupabaseClient } from '@supabase/supabase-js';
import { clientIp, cors, json } from './http.ts';
import { createOtpProvider, type Env } from './otp-provider.ts';

export type Deps = {
  env: Env;
  admin: SupabaseClient; // service_role: só existe dentro da função
  createAnon: () => SupabaseClient;
  background: (p: Promise<unknown>) => void;
};
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const GENERIC = 'Se o CPF estiver ativo, o código chega em instantes no WhatsApp cadastrado.';
const INVALID = 'Código inválido ou expirado.';

/** Ações: request (envia OTP), verify (troca OTP por sessão oficial do Supabase Auth), signup. */
export function customerAuthHandler({ env, admin, createAnon, background }: Deps) {
  return async (request: Request): Promise<Response> => {
    const headers = cors(env, request);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, headers);
    const reply = (body: unknown, status = 200) => json(body, status, headers);
    try {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

      if (body.action === 'request') {
        const provider = createOtpProvider(admin, env); // falha fechada quando não há provedor
        const { data, error } = await admin.rpc('otp_request', { p_cpf: str(body.cpf), p_ip: clientIp(request) });
        if (error)
          return error.hint === 'invalid_cpf'
            ? reply({ error: 'invalid_cpf', message: 'CPF inválido.' }, 400)
            : Promise.reject(error);
        if (data.error)
          return reply({ error: data.error, retry_after: data.retry_after, message: 'Aguarde para pedir um novo código.' }, 429);
        // Envio em segundo plano: o tempo de resposta não revela se o CPF existe.
        if (data.delivery)
          background(provider.send(data.delivery).catch(() => console.error('otp_delivery_failed', provider.name)));
        return reply({ challenge_id: data.challenge_id, expires_at: data.expires_at, expires_in: 60, message: GENERIC });
      }

      if (body.action === 'verify') {
        const challenge = str(body.challenge_id, 36);
        const code = str(body.code, 6);
        if (!/^[0-9a-f-]{36}$/i.test(challenge) || !/^\d{6}$/.test(code))
          return reply({ error: 'invalid_code', message: INVALID }, 400);
        const { data, error } = await admin.rpc('otp_verify', { p_challenge: challenge, p_code: code });
        if (error) throw error;
        if (!data) return reply({ error: 'invalid_code', message: INVALID }, 400);
        const session = await issueSession(admin, createAnon(), data.customer_id, data.auth_user_id);
        return reply({ session });
      }

      if (body.action === 'signup') {
        const { error } = await admin.rpc('customer_signup', {
          p_name: str(body.name, 120),
          p_cpf: str(body.cpf, 14),
          p_phone: str(body.phone, 20),
          p_birth_date: str(body.birth_date, 10) || null,
          p_ip: clientIp(request),
        });
        if (error)
          return error.code === 'P0001'
            ? reply({ error: error.hint, message: error.message }, error.hint === 'rate_limited' ? 429 : 400)
            : Promise.reject(error);
        return reply({ message: 'Cadastro recebido. Leve um documento com foto à barbearia para liberar o acesso.' });
      }
      return reply({ error: 'unknown_action' }, 400);
    } catch (e) {
      console.error('customer_auth_failed', e instanceof Error ? e.name : (e as { code?: string })?.code);
      return reply({ error: 'unavailable', message: 'Não foi possível concluir agora. Tente novamente.' }, 503);
    }
  };
}

/** Sessão emitida pelo próprio Supabase Auth: generateLink (admin) + verifyOtp. Nenhum token é criado à mão. */
async function issueSession(admin: SupabaseClient, anon: SupabaseClient, customerId: string, userId: string | null) {
  const email = `${customerId}@cliente.barbershop.invalid`; // endereço técnico, nunca recebe mensagens
  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { kind: 'customer' } });
    if (error) throw error;
    const { error: linkError } = await admin.rpc('link_customer_auth', { p_customer: customerId, p_user: data.user.id });
    if (linkError) throw linkError;
  }
  const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  const { data, error: verifyError } = await anon.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' });
  if (verifyError || !data.session) throw verifyError ?? new Error('session_missing');
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
