import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { rpc, supabase } from './api';

export type Staff = {
  id: string;
  full_name: string;
  email: string;
  unit: { id: string; name: string; timezone: string };
  roles: string[];
  permissions: string[];
};
type Auth = { status: 'loading' | 'out' | 'denied' | 'in'; staff: Staff | null; can: (permission: string) => boolean };
const AuthContext = createContext<Auth>({ status: 'loading', staff: null, can: () => false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<{ user: string; staff: Staff | null } | null>(null);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_OUT') client.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [client]);
  const user = session?.user.id;
  useEffect(() => {
    if (!user) return;
    rpc<Staff | null>('my_staff_profile').then(
      (staff) => setProfile({ user, staff }),
      () => setProfile({ user, staff: null }),
    );
  }, [user]);
  const current = profile && profile.user === user ? profile : null;
  const status = session === undefined ? 'loading' : !session ? 'out' : !current ? 'loading' : current.staff ? 'in' : 'denied';
  const staff = status === 'in' ? current!.staff : null;
  // Só organiza a interface; quem decide é o banco, em cada operação.
  return <AuthContext value={{ status, staff, can: (p) => staff?.permissions.includes(p) ?? false }}>{children}</AuthContext>;
}
export const useAuth = () => use(AuthContext);
export const useStaff = () => {
  const { staff } = use(AuthContext);
  if (!staff) throw new Error('Sessão ausente');
  return staff;
};
