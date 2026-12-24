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
import { ArrowDownLeft, ArrowUpRight, Check, Lock, LockOpen } from 'lucide-react-native';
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
import { ItemPicture } from './art';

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
export function useCountUp(target: number, start = 0) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(start || target);
  const [from, setFrom] = useState(start);
  useEffect(() => {
    if (reduced) return;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - began) / 700);
      setValue(Math.round(from + (target - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
      else setFrom(target);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, from, reduced]);
  return reduced ? target : value;
}

/** Faixa vinho com o saldo e a cartela. Ocupa a largura toda da Home; na Carteira quem aparece é o cartão (card.tsx). */
export function PointsBand({ home }: { home: MyHome }) {
  const { wallet, goal } = home;
  const shown = useCountUp(wallet.available);
  const progress = goal ? goalProgress(wallet.available, goal.points_cost) : null;
  return (
    <View style={{ backgroundColor: shop.wine, padding: 20, gap: 14 }}>
      <View
        accessible
        accessibilityLabel={`Você tem ${format.points(wallet.available)}`}
        style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}
      >
        <Text variant="hero" style={{ color: shop.white, fontSize: 32, lineHeight: 36 }}>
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

/** Sem foto cadastrada, mostra a ilustração do item, nunca uma imagem que pareça foto real. */
export function RewardArt({ reward, height }: { reward: Reward; height: number }) {
  const { colors } = useTheme();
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
      <ItemPicture name={reward.name} kind={reward.age_restricted ? 'alcohol' : reward.category} size={height * 1.02} />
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
      <RewardArt reward={reward} height={124} />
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
