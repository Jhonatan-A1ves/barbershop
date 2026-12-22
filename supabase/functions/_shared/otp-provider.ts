import type { SupabaseClient } from '@supabase/supabase-js';

export type OtpDelivery = { phone: string; phone_masked: string; code: string };
export interface OTPProvider {
  readonly name: string;
  send(delivery: OtpDelivery): Promise<void>;
}
export type Env = (key: string) => string | undefined;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'kong', 'host.docker.internal']);
export const isLocalUrl = (url: string | undefined) => {
  try {
    const { hostname } = new URL(url ?? '');
    return LOCAL_HOSTS.has(hostname) || hostname.startsWith('supabase_kong_');
  } catch {
    return false;
  }
};

/**
 * Entrega o código só na caixa local protegida (`npm run otp`).
 * Três travas independentes: APP_ENV=local, URL local do Supabase e a função dev_otp_deliver,
 * que o banco recusa quando private.environment não é 'local'.
 */
export class MockOTPProvider implements OTPProvider {
  readonly name = 'mock';
  private readonly db: SupabaseClient;
  constructor(db: SupabaseClient, env: Env) {
    if (env('APP_ENV') !== 'local' || !isLocalUrl(env('SUPABASE_URL')))
      throw new Error('MockOTPProvider só funciona em desenvolvimento local.');
    this.db = db;
  }
  async send({ phone_masked, code }: OtpDelivery) {
    const { error } = await this.db.rpc('dev_otp_deliver', { p_phone_masked: phone_masked, p_code: code });
    if (error) throw new Error('Falha na caixa local de OTP.');
  }
}

/** Ponto de encaixe da integração real. O provedor ainda será escolhido; nada é enviado até lá. */
export class WhatsAppOTPProvider implements OTPProvider {
  readonly name = 'whatsapp';
  async send(): Promise<void> {
    throw new Error('Provedor de WhatsApp ainda não configurado.');
  }
}

export function createOtpProvider(db: SupabaseClient, env: Env): OTPProvider {
  switch (env('OTP_PROVIDER')) {
    case 'mock':
      return new MockOTPProvider(db, env);
    case 'whatsapp':
      return new WhatsAppOTPProvider();
    default:
      throw new Error('Defina OTP_PROVIDER.');
  }
}
