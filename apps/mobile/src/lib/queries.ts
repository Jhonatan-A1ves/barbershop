import type {
  BookingOptions,
  LoyaltyTransaction,
  MyAppointment,
  MyHome,
  Plan,
  Slot,
  Notification,
  Redemption,
  Reward,
} from '@barbershop/shared';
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

/** Atualiza sozinha com o app aberto: os pontos aparecem segundos depois do pagamento no balcão. */
export const useHome = () => useQuery({ queryKey: ['home'], queryFn: () => rpc<MyHome>('my_home'), refetchInterval: 30_000 });
export const useBookingOptions = () => useQuery({ queryKey: ['booking'], queryFn: () => rpc<BookingOptions>('booking_options') });
export const useAppointments = () =>
  useQuery({ queryKey: ['appointments'], queryFn: () => rpc<MyAppointment[]>('my_appointments') });
export const usePlans = () => useQuery({ queryKey: ['plans'], queryFn: () => rpc<Plan[]>('list_plans') });
export const useSlots = (services: string[], day: string | null, staff: string | null) =>
  useQuery({
    queryKey: ['slots', [...services].sort(), day, staff],
    queryFn: () => rpc<Slot[]>('available_slots', { p_services: services, p_day: day, p_staff: staff }),
    enabled: services.length > 0 && day !== null,
    staleTime: 10_000, // outra pessoa pode reservar enquanto o cliente escolhe
  });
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
