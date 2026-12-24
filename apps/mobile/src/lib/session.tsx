import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { clearReminders } from './reminders';
import { supabase } from './supabase';

const SessionContext = createContext<{ session: Session | null; ready: boolean }>({ session: null, ready: false });
export const useSession = () => use(SessionContext);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ session: Session | null; ready: boolean }>({ session: null, ready: false });
  const client = useQueryClient();
  useEffect(() => {
    supabase.auth.getSession().then(
      ({ data }) => setState({ session: data.session, ready: true }),
      () => setState({ session: null, ready: true }),
    );
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ session, ready: true });
      if (event === 'SIGNED_OUT') {
        client.clear();
        clearReminders().catch(() => {});
      } // nada do cliente anterior fica em memória
    });
    return () => data.subscription.unsubscribe();
  }, [client]);
  return <SessionContext value={state}>{children}</SessionContext>;
}
