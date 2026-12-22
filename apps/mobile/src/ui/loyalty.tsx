import {
  cardColors,
  duration,
  format,
  goalProgress,
  radius,
  type LoyaltyTransaction,
  type MyHome,
  type Reward,
} from '@barbershop/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Beer,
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

function Tooth({ fill, index, height }: { fill: number; index: number; height: number }) {
  const reduced = useReducedMotion();
  const level = useSharedValue(reduced ? fill : 0);
  useEffect(() => {
    level.value = reduced
      ? fill
      : withDelay(index * 55, withTiming(fill, { duration: duration.slow, easing: Easing.out(Easing.cubic) }));
  }, [fill, index, level, reduced]);
  const animated = useAnimatedStyle(() => ({ height: level.value * height }));
  return (
    <View
      style={{
        flex: 1,
        height,
        backgroundColor: cardColors.tooth,
        borderBottomLeftRadius: 5,
        borderBottomRightRadius: 5,
        overflow: 'hidden',
      }}
    >
      <Animated.View style={[{ backgroundColor: cardColors.gold }, animated]} />
    </View>
  );
}

/** Assinatura visual: um pente em que cada dente vale um décimo da meta (um corte pago). */
export function Comb({ available, cost, height = 34 }: { available: number; cost: number; height?: number }) {
  const { teeth, ratio } = goalProgress(available, cost);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Progresso até o corte gratuito"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
    >
      <View
        style={{
          height: 9,
          borderTopLeftRadius: 5,
          borderTopRightRadius: 5,
          backgroundColor: ratio > 0 ? cardColors.gold : cardColors.tooth,
        }}
      />
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {teeth.map((fill, i) => (
          <Tooth key={i} fill={fill} index={i} height={height} />
        ))}
      </View>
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

export function LoyaltyCard({ home }: { home: MyHome }) {
  const { wallet, goal, customer, unit } = home;
  const shown = useCountUp(wallet.available);
  const progress = goal ? goalProgress(wallet.available, goal.points_cost) : null;
  return (
    <LinearGradient
      colors={[cardColors.from, cardColors.to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={{
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: cardColors.edge,
        padding: 22,
        gap: 20,
        boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text weight={800} style={{ color: cardColors.text, letterSpacing: -0.3 }}>
          {unit.name}
        </Text>
        <Text variant="small" weight={600} style={{ color: cardColors.muted }}>
          {customer.full_name}
        </Text>
      </View>
      <View
        style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}
        accessible
        accessibilityLabel={`Você possui ${format.points(wallet.available)}`}
      >
        <Text variant="hero" style={{ color: cardColors.text, fontSize: 64, lineHeight: 66 }}>
          {format.integer(shown)}
        </Text>
        <Text variant="heading" weight={600} style={{ color: cardColors.muted, paddingBottom: 8 }}>
          {wallet.available === 1 ? 'ponto' : 'pontos'}
        </Text>
      </View>
      {goal && progress ? (
        <View style={{ gap: 14 }}>
          <Comb available={wallet.available} cost={goal.points_cost} />
          <Text weight={600} style={{ color: cardColors.text }}>
            {progress.reached
              ? 'Seu corte gratuito está liberado.'
              : `Faltam ${format.points(progress.missing)} para seu próximo corte gratuito.`}
          </Text>
        </View>
      ) : null}
      {wallet.reserved > 0 ? (
        <Text variant="small" style={{ color: cardColors.muted }}>
          {format.points(wallet.reserved)} em reserva até a retirada
        </Text>
      ) : null}
    </LinearGradient>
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
        backgroundColor: reward.is_goal ? colors.goldSoft : colors.elevated,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={iconSize} color={reward.is_goal ? colors.gold : colors.muted} strokeWidth={1.4} />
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
        <Text variant="small" weight={700} tone="gold">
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
