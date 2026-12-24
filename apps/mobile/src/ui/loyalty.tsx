import {
  duration,
  format,
  goalProgress,
  radius,
  shop,
  type LoyaltyTransaction,
  type MyHome,
  type Reward,
} from '@barbershop/shared';
import { Image } from 'expo-image';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Beer,
  Check,
  CupSoda,
  Gift,
  Lock,
  LockOpen,
  Scissors,
  SprayCan,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { supabaseUrl } from '~/lib/supabase';
import { Row, Text, useTheme, useWide } from '.';

function Stamp({ fill, index, size }: { fill: number; index: number; size: number }) {
  const reduced = useReducedMotion();
  const level = useSharedValue(reduced ? fill : 0);
  useEffect(() => {
    level.value = reduced
      ? fill
      : withDelay(index * 55, withTiming(fill, { duration: duration.slow, easing: Easing.out(Easing.cubic) }));
  }, [fill, index, level, reduced]);
  const animated = useAnimatedStyle(() => ({ width: `${level.value * 110}%` }));
  return (
    <View
      style={{
        flex: 1,
        height: size,
        borderRadius: 4,
        borderWidth: 2,
        borderColor: shop.white,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={[{ position: 'absolute', left: -1, top: -1, bottom: -1, backgroundColor: shop.white }, animated]} />
      {fill === 1 ? (
        <View style={{ zIndex: 1 }}>
          <Check size={16} strokeWidth={3.5} color={shop.wine} />
        </View>
      ) : null}
    </View>
  );
}

/** Assinatura visual: a cartela de dez carimbos. Cada um vale um décimo da meta. */
export function StampCard({ available, cost, size = 30 }: { available: number; cost: number; size?: number }) {
  const { teeth, ratio } = goalProgress(available, cost);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Progresso até o corte grátis"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      style={{ flexDirection: 'row', gap: 5 }}
    >
      {teeth.map((fill, i) => (
        <Stamp key={i} fill={fill} index={i} size={size} />
      ))}
    </View>
  );
}

/** Conta de forma curta até o novo saldo; com movimento reduzido, mostra o valor final. */
export function useCountUp(target: number) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(target);
  const [from, setFrom] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const start = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / 700);
      setValue(Math.round(from + (target - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
      else setFrom(target);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, from, reduced]);
  return reduced ? target : value;
}

/** Faixa vinho com o saldo e a cartela. Na Home ocupa a largura toda; na Carteira vira um cartão. */
export function PointsBand({ home, card }: { home: MyHome; card?: boolean }) {
  const { wallet, goal } = home;
  const shown = useCountUp(wallet.available);
  const progress = goal ? goalProgress(wallet.available, goal.points_cost) : null;
  return (
    <View style={{ backgroundColor: shop.wine, borderRadius: card ? radius.lg : 0, padding: 20, gap: 14 }}>
      <View
        accessible
        accessibilityLabel={`Você tem ${format.points(wallet.available)}`}
        style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}
      >
        <Text variant="hero" style={{ color: shop.white, fontSize: card ? 48 : 32, lineHeight: card ? 52 : 36 }}>
          {format.integer(shown)} {wallet.available === 1 ? 'ponto' : 'pontos'}
        </Text>
        {wallet.reserved > 0 ? (
          <Text variant="small" weight={600} style={{ color: '#F3D9DD' }}>
            {wallet.reserved} em reserva
          </Text>
        ) : null}
      </View>
      {goal && progress ? (
        <>
          <StampCard available={wallet.available} cost={goal.points_cost} />
          <Text weight={600} style={{ color: shop.white }}>
            {progress.reached
              ? 'Seu corte grátis está liberado.'
              : `Faltam ${format.points(progress.missing)} para o corte grátis.`}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const rewardIcons: Record<string, LucideIcon> = {
  service: Scissors,
  drink: CupSoda,
  alcohol: Beer,
  product: SprayCan,
  promo: Gift,
};

/** Sem foto cadastrada, mostra uma ilustração por categoria, nunca uma imagem que pareça foto real. */
export function RewardArt({ reward, height, iconSize = 34 }: { reward: Reward; height: number; iconSize?: number }) {
  const { colors } = useTheme();
  const Icon = rewardIcons[reward.age_restricted ? 'alcohol' : reward.category] ?? Gift;
  if (reward.image_path)
    return (
      <Image
        source={`${supabaseUrl}/storage/v1/object/public/catalog/${reward.image_path}`}
        alt={reward.name}
        contentFit="cover"
        transition={200}
        style={{ height, width: '100%', backgroundColor: colors.elevated }}
      />
    );
  return (
    <View
      style={{
        height,
        backgroundColor: reward.is_goal ? colors.accentSoft : colors.elevated,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={iconSize} color={reward.is_goal ? colors.accent : colors.muted} strokeWidth={1.4} />
    </View>
  );
}

export function RewardCard({
  reward,
  available,
  onPress,
  width,
}: {
  reward: Reward;
  available: number;
  onPress: () => void;
  width?: number;
}) {
  const { colors } = useTheme();
  const wide = useWide();
  const enough = available >= reward.points_cost;
  const status = !reward.available
    ? 'Indisponível agora'
    : enough
      ? 'Pode resgatar'
      : `Faltam ${format.integer(reward.points_cost - available)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${reward.name}, ${format.points(reward.points_cost)}. ${status}`}
      onPress={onPress}
      style={({ pressed }) => ({
        width,
        flexGrow: width ? 0 : 1,
        flexBasis: width ? undefined : wide ? 200 : '46%',
        maxWidth: width ? undefined : wide ? 236 : '48.5%',
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        overflow: 'hidden',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <RewardArt reward={reward} height={92} />
      <View style={{ padding: 14, gap: 3 }}>
        <Text weight={700} numberOfLines={1}>
          {reward.name}
        </Text>
        <Text variant="small" weight={700} tone="accent">
          {format.points(reward.points_cost)}
        </Text>
        <Text variant="small" tone={reward.available && enough ? 'successText' : 'muted'}>
          {status}
        </Text>
      </View>
    </Pressable>
  );
}

export function TransactionRow({ t, last }: { t: LoyaltyTransaction; last?: boolean }) {
  const moved = t.points !== 0 ? t.points : -t.reserved_delta;
  const icon = t.kind === 'reserve' ? Lock : t.kind === 'release' ? LockOpen : moved > 0 ? ArrowDownLeft : ArrowUpRight;
  return (
    <Row
      last={last}
      icon={icon}
      title={t.description}
      subtitle={`${format.dayLabel(t.created_at)}, ${format.time(t.created_at)}`}
      right={
        <Text weight={700} tone={t.points > 0 ? 'successText' : t.points === 0 ? 'muted' : 'text'}>
          {moved > 0 ? '+' : '−'}
          {format.integer(Math.abs(moved))}
        </Text>
      }
    />
  );
}
