import type { SupabaseClient } from '@supabase/supabase-js';
import { cors, json } from './http.ts';
import type { Env } from './otp-provider.ts';

export type StaffDeps = { env: Env; admin: SupabaseClient; createCaller: (authorization: string) => SupabaseClient };

/** Convida um funcionário por e-mail. A permissão é verificada com o token de quem chamou. */
export function staffAdminHandler({ env, admin, createCaller }: StaffDeps) {
  return async (request: Request): Promise<Response> => {
    const headers = cors(env, request);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const reply = (body: unknown, status = 200) => json(body, status, headers);
    try {
      const { data: me } = await createCaller(request.headers.get('authorization') ?? '').rpc('my_staff_profile');
      if (!me?.permissions?.includes('staff.manage'))
        return reply({ message: 'Você não tem permissão para esta operação.' }, 403);
      const body = (await request.json()) as { name?: string; email?: string; role?: string };
      const name = body.name?.trim() ?? '';
      const email = body.email?.trim().toLowerCase() ?? '';
      if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) return reply({ message: 'Confira nome e e-mail.' }, 400);
      if (!['admin', 'manager', 'barber', 'attendant'].includes(body.role ?? ''))
        return reply({ message: 'Perfil inválido.' }, 400);
      // Quem não é administrador só convida para os perfis operacionais.
      if (!me.roles.includes('admin') && !['barber', 'attendant'].includes(body.role!))
        return reply({ message: 'Somente administradores podem convidar para este perfil.' }, 403);
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${env('ADMIN_URL')}/definir-senha`,
      });
      if (error) return reply({ message: 'Não foi possível convidar este e-mail. Ele já pode ter uma conta.' }, 409);
      const { error: dbError } = await admin.rpc('register_staff', {
        p_actor: me.id,
        p_user: data.user.id,
        p_name: name,
        p_email: email,
        p_role: body.role,
      });
      if (dbError) {
        await admin.auth.admin.deleteUser(data.user.id);
        throw dbError;
      }
      return reply({ ok: true });
    } catch {
      console.error('staff_admin_failed');
      return reply({ message: 'Não foi possível concluir agora.' }, 503);
    }
  };
}
