/** Contratos usados pelas telas. `npm run db:types` gera o espelho completo do schema. */
export type Wallet = {
  balance: number;
  reserved: number;
  available: number;
  debt: number;
  total_earned: number;
  total_used: number;
  total_expired: number;
};
export type MyHome = {
  customer: {
    id: string;
    full_name: string;
    cpf_masked: string;
    phone_masked: string | null;
    avatar_path: string | null;
    birth_date: string | null;
    member_since: string;
  };
  unit: { name: string; timezone: string };
  wallet: Wallet;
  goal: { reward_id: string; name: string; points_cost: number } | null;
  unread: number;
  open_redemptions: number;
  next_appointment: { id: string; starts_at: string; staff_name: string; services: string[] } | null;
  pending_review: { sale_id: string; paid_at: string; services: string[] } | null;
  reminders: { id: string; starts_at: string; remind_at: string }[];
  plans: CustomerPlan[];
};
export type PlanKind = 'subscription' | 'package';
export const planKinds: Record<PlanKind, string> = { subscription: 'Assinatura', package: 'Pacote' };
export type Plan = {
  id: string;
  kind: PlanKind;
  name: string;
  description: string;
  price_cents: number;
  full_price_cents: number;
  validity_days: number;
  points_earned: number;
  items: { service_id: string; name: string; quantity: number }[];
};
export type CustomerPlan = {
  id: string;
  plan_id: string;
  name: string;
  kind: PlanKind;
  price_cents: number;
  starts_at: string;
  ends_at: string;
  items: { service_id: string; name: string; total: number; used: number }[];
};
export type BookingService = {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  duration_min: number;
  points_earned: number;
};
export type BookingOptions = {
  services: BookingService[];
  staff: { id: string; name: string }[];
  open_weekdays: number[];
  max_days: number;
  cancel_minutes: number;
  reminder_minutes: number;
};
export type Slot = { starts_at: string; staff_id: string; staff_name: string };
export type MyAppointment = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  total_cents: number;
  staff_name: string;
  cancel_reason: string | null;
  cancel_until: string;
  can_cancel: boolean;
  remind_at: string;
  services: { name: string; price_cents: number; duration_min: number }[];
};
export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export const appointmentStatuses: Record<AppointmentStatus, string> = {
  scheduled: 'Marcado',
  completed: 'Atendido',
  cancelled: 'Cancelado',
  no_show: 'Faltou',
};
export type RewardCategory = 'service' | 'drink' | 'product' | 'promo';
export const rewardCategories: Record<RewardCategory, string> = {
  service: 'Serviços',
  drink: 'Bebidas',
  product: 'Produtos',
  promo: 'Promoções',
};
export type Reward = {
  id: string;
  category: RewardCategory;
  name: string;
  description: string;
  image_path: string | null;
  points_cost: number;
  is_featured: boolean;
  is_goal: boolean;
  age_restricted: boolean;
  available: boolean;
};
export type LoyaltyKind =
  | 'sale_credit'
  | 'promo_credit'
  | 'redemption_debit'
  | 'reserve'
  | 'release'
  | 'reversal'
  | 'debt_settlement'
  | 'adjustment'
  | 'expiration';
export const loyaltyKinds: Record<LoyaltyKind, string> = {
  sale_credit: 'Crédito por venda',
  promo_credit: 'Crédito promocional',
  redemption_debit: 'Resgate',
  reserve: 'Reserva',
  release: 'Liberação de reserva',
  reversal: 'Estorno',
  debt_settlement: 'Compensação de estorno',
  adjustment: 'Ajuste administrativo',
  expiration: 'Expiração',
};
export type LoyaltyTransaction = {
  id: string;
  seq: number;
  kind: LoyaltyKind;
  points: number;
  reserved_delta: number;
  balance_after: number;
  description: string;
  created_at: string;
};
export type RedemptionStatus = 'pending' | 'reserved' | 'completed' | 'cancelled' | 'expired';
export const redemptionStatuses: Record<RedemptionStatus, string> = {
  pending: 'Pendente',
  reserved: 'Reservado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  expired: 'Expirado',
};
export type Redemption = {
  id: string;
  reward_name: string;
  points: number;
  code: string;
  status: RedemptionStatus;
  age_restricted: boolean;
  created_at: string;
  expires_at: string;
  completed_at: string | null;
};
export type Notification = { id: string; kind: string; title: string; body: string; created_at: string; read_at: string | null };
export const QR_PREFIX = 'barbershop:redeem:';
