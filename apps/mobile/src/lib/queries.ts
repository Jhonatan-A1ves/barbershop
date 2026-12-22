import type { LoyaltyTransaction, MyHome, Notification, Redemption, Reward } from '@barbershop/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, rpc, supabase } from './supabase';

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new ApiError('Não foi possível carregar. Tente de novo.', error.code ?? 'network');
  return data as T[];
}
export type Visit = {
  id: string;
  number: number;
  paid_at: string;
  status: string;
  total_cents: number;
  points_earned: number;
  points_bonus: number;
  sale_items: { name: string; quantity: number }[];
};

export const useHome = () => useQuery({ queryKey: ['home'], queryFn: () => rpc<MyHome>('my_home') });
export const useRewards = () => useQuery({ queryKey: ['rewards'], queryFn: () => rpc<Reward[]>('my_rewards') });
export const useTransactions = (limit: number) =>
  useQuery({
    queryKey: ['transactions', limit],
    queryFn: () =>
      rows<LoyaltyTransaction>(
        supabase
          .from('loyalty_transactions')
          .select('id,seq,kind,points,reserved_delta,balance_after,description,created_at')
          .order('seq', { ascending: false })
          .limit(limit),
      ),
  });
export const useRedemptions = () =>
  useQuery({
    queryKey: ['redemptions'],
    queryFn: () =>
      rows<Redemption>(
        supabase
          .from('redemptions')
          .select('id,reward_name,points,code,status,age_restricted,created_at,expires_at,completed_at')
          .order('created_at', { ascending: false })
          .limit(50),
      ),
    // O balcão confirma a entrega; enquanto há um código aberto, consultamos de tempos em tempos.
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'reserved') ? 5000 : false),
  });
export const useVisits = () =>
  useQuery({
    queryKey: ['visits'],
    queryFn: () =>
      rows<Visit>(
        supabase
          .from('sales')
          .select('id,number,paid_at,status,total_cents,points_earned,points_bonus,sale_items(name,quantity)')
          .in('status', ['paid', 'refunded'])
          .order('paid_at', { ascending: false })
          .limit(50),
      ),
  });
export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      rows<Notification>(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)),
  });

export function useAction<A, R>(fn: (args: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries() });
}
