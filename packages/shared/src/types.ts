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
