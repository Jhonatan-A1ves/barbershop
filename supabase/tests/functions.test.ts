import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { customerAuthHandler } from '../functions/_shared/customer-auth.ts';
import { createOtpProvider, isLocalUrl, type Env } from '../functions/_shared/otp-provider.ts';
import { staffAdminHandler } from '../functions/_shared/staff-admin.ts';

const env =
  (o: Record<string, string> = {}): Env =>
  (k) =>
    ({
      APP_ENV: 'local',
      OTP_PROVIDER: 'mock',
      SUPABASE_URL: 'http://kong:8000',
      ALLOWED_ORIGINS: 'http://localhost:8081',
      ...o,
    })[k];
const post = (body: unknown, headers = {}) => new Request('http://f/', { method: 'POST', body: JSON.stringify(body), headers });
const db = (rpc: (...a: unknown[]) => unknown) =>
  ({ rpc: vi.fn(async (...a: unknown[]) => rpc(...a)) }) as unknown as SupabaseClient;

describe('provedor de OTP', () => {
  it('23 · mock recusa produção por ambiente e por URL', () => {
    const c = db(() => ({}));
    expect(createOtpProvider(c, env()).name).toBe('mock');
    expect(() => createOtpProvider(c, env({ APP_ENV: 'production' }))).toThrow();
    expect(() => createOtpProvider(c, env({ SUPABASE_URL: 'https://abc.supabase.co' }))).toThrow();
    expect(() => createOtpProvider(c, env({ OTP_PROVIDER: '' }))).toThrow();
    expect(isLocalUrl('http://localhost.evil.com')).toBe(false);
  });
});

describe('customer-auth', () => {
  const run = (admin: SupabaseClient, body: unknown, e = env()) =>
    customerAuthHandler({ env: e, admin, createAnon: () => admin, background: (p) => void p })(post(body));
  it('a resposta pública nunca contém código ou telefone e é igual para CPF desconhecido', async () => {
    const base = { challenge_id: 'x', expires_at: 'y' };
    const known = await (
      await run(
        db(() => ({ data: { ...base, delivery: { phone: '+5565900000001', phone_masked: '(65)', code: '654321' } } })),
        { action: 'request', cpf: '1' },
      )
    ).text();
    const unknown = await (
      await run(
        db(() => ({ data: { ...base, delivery: null } })),
        { action: 'request', cpf: '1' },
      )
    ).text();
    expect(known).toBe(unknown);
    expect(known).not.toMatch(/654321|0000001/);
  });
  it('sem provedor configurado, falha fechada', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      (
        await run(
          db(() => ({ data: {} })),
          { action: 'request' },
          env({ OTP_PROVIDER: '' }),
        )
      ).status,
    ).toBe(503);
    log.mockRestore();
  });
  it('código inválido não cria sessão', async () => {
    const admin = db(() => ({ data: null }));
    expect((await run(admin, { action: 'verify', challenge_id: crypto.randomUUID(), code: '123456' })).status).toBe(400);
    expect((await run(admin, { action: 'verify', challenge_id: "' or 1=1", code: '123456' })).status).toBe(400);
  });
  it('CORS só aceita origens configuradas', async () => {
    const h = customerAuthHandler({ env: env(), admin: db(() => ({})), createAnon: () => db(() => ({})), background: () => {} });
    const preflight = (origin: string) => h(new Request('http://f/', { method: 'OPTIONS', headers: { origin } }));
    expect((await preflight('http://localhost:8081')).headers.get('access-control-allow-origin')).toBe('http://localhost:8081');
    expect((await preflight('https://evil.test')).headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('staff-admin', () => {
  const run = (me: unknown, role: string) => {
    const invite = vi.fn(async () => ({ data: { user: { id: 'u' } } }));
    const admin = { ...db(() => ({})), auth: { admin: { inviteUserByEmail: invite } } } as unknown as SupabaseClient;
    return staffAdminHandler({
      env: env({ ADMIN_URL: 'http://localhost:5173' }),
      admin,
      createCaller: () => db(() => ({ data: me })),
    })(post({ name: 'Ana', email: 'a@b.co', role })).then((r) => [r.status, invite.mock.calls.length]);
  };
  it('exige permissão e impede convite acima do próprio perfil', async () => {
    expect(await run(null, 'barber')).toEqual([403, 0]);
    expect(await run({ roles: ['barber'], permissions: [] }, 'barber')).toEqual([403, 0]);
    expect(await run({ roles: ['manager'], permissions: ['staff.manage'] }, 'admin')).toEqual([403, 0]);
    expect(await run({ id: 'm', roles: ['admin'], permissions: ['staff.manage'] }, 'admin')).toEqual([200, 1]);
  });
});
