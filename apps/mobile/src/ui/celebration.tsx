import { format, goalProgress, pointsGain, shop, type MyHome, type PointsGain } from '@barbershop/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic, Text } from '.';
import { face } from './art';
import { useCountUp } from './loyalty';

const FIRST = 650; // espera o painel abrir antes do primeiro carimbo
const STEP = 260;

/** Um carimbo que bate na cartela: chega grande, encosta e marca. */
function StampHit({ before, after, order }: { before: number; after: number; order: number }) {
  const reduced = useReducedMotion();
  const level = useSharedValue(reduced ? after : before);
  const scale = useSharedValue(1);
  useEffect(() => {
    if (order < 0 || reduced) return;
    const at = FIRST + order * STEP;
    level.set(withDelay(at + 120, withTiming(after, { duration: 90 })));
    scale.set(
      withDelay(
        at,
        withSequence(
          withTiming(1.9, { duration: 120 }),
          withTiming(0.9, { duration: 90 }),
          withSpring(1, { damping: 7, stiffness: 260 }),
        ),
      ),
    );
    const t = setTimeout(haptic.tap, at + 210);
    return () => clearTimeout(t);
  }, [after, level, order, reduced, scale]);
  const box = useAnimatedStyle(() => ({
    backgroundColor: level.value >= 0.999 ? shop.white : shop.wine,
    transform: [{ scale: scale.value }],
    zIndex: scale.value > 1.02 ? 2 : 1,
  }));
  const fill = useAnimatedStyle(() => ({ width: `${level.value * 110}%` }));
  const mark = useAnimatedStyle(() => ({ opacity: level.value >= 0.999 ? 1 : 0 }));
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          height: 34,
          borderRadius: 5,
          borderWidth: 2,
          borderColor: shop.white,
          backgroundColor: shop.wine,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        },
        box,
      ]}
    >
      <Animated.View style={[{ position: 'absolute', left: -1, top: -1, bottom: -1, backgroundColor: shop.white }, fill]} />
      <Animated.View style={mark}>
        <Check size={18} strokeWidth={3.5} color={shop.wine} />
      </Animated.View>
    </Animated.View>
  );
}

const COLORS = [shop.mint, shop.white, shop.brass, shop.mintDeep, shop.ink];
type Bit = { x: number; delay: number; drift: number; spin: number; size: number; color: string };
function Confetti({ bit, clock, height }: { bit: Bit; clock: SharedValue<number>; height: number }) {
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, clock.value - bit.delay);
    return {
      opacity: t > 0 && t < 1.9 ? 1 : 0,
      transform: [
        { translateY: -30 + t * t * height * 0.32 + t * height * 0.1 },
        { translateX: Math.sin(t * 4 + bit.spin) * bit.drift },
        { rotate: `${t * bit.spin * 160}deg` },
        { scaleX: Math.cos(t * 7 + bit.spin) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: bit.x,
          top: 0,
          width: bit.size,
          height: bit.size * 0.55,
          backgroundColor: bit.color,
          borderRadius: 1,
        },
        style,
      ]}
    />
  );
}
function Party({ width, height }: { width: number; height: number }) {
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.set(withDelay(FIRST + STEP, withTiming(3.2, { duration: 3200, easing: Easing.linear })));
  }, [clock]);
  const bits = useMemo<Bit[]>(
    () =>
      Array.from({ length: 44 }, (_, i) => {
        // Sequência fixa: espalha sem depender de sorteio.
        const r = (n: number) => ((i * n + 0.5) * 0.618034) % 1;
        return {
          x: r(1) * width,
          delay: r(7) * 1.2,
          drift: 14 + r(3) * 26,
          spin: 1 + r(5) * 3,
          size: 9 + r(11) * 9,
          color: COLORS[i % COLORS.length]!,
        };
      }),
    [width],
  );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {bits.map((bit, i) => (
        <Confetti key={i} bit={bit} clock={clock} height={height} />
      ))}
    </View>
  );
}

function Panel({ gain, goal, onClose }: { gain: PointsGain; goal: MyHome['goal']; onClose: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const shown = useCountUp(gain.after, gain.before);
  const pop = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) pop.set(withSpring(1, { damping: 9, stiffness: 120 }));
    const t = setTimeout(haptic.success, gain.reached ? FIRST + STEP : 100);
    return () => clearTimeout(t);
  }, [gain.reached, pop, reduced]);
  const portrait = useAnimatedStyle(() => ({
    transform: [{ scale: 0.6 + pop.value * 0.4 }, { rotate: `${(1 - pop.value) * -14}deg` }],
  }));
  const cost = goal?.points_cost ?? 0;
  const [was, now] = [goalProgress(gain.before, cost).teeth, goalProgress(gain.after, cost).teeth];
  const changed = now.map((v, i) => v !== was[i]);
  const missing = Math.max(0, cost - gain.after);
  const button = { minHeight: 52, borderRadius: 8, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View
      accessibilityViewIsModal
      style={{
        flex: 1,
        backgroundColor: shop.wine,
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 24,
        paddingHorizontal: 24,
        alignItems: 'center',
      }}
    >
      {gain.reached && !reduced ? <Party width={width} height={height} /> : null}
      <View style={{ zIndex: 1, flex: 1, width: '100%', maxWidth: 440, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <Animated.View style={portrait}>
          <Image
            source={face}
            accessible={false}
            alt=""
            resizeMode="contain"
            style={{ height: Math.min(250, height * 0.3), width: Math.min(250, height * 0.3) * 0.55 }}
          />
        </Animated.View>
        <View style={{ alignItems: 'center', gap: 4 }} accessibilityLiveRegion="polite">
          <Text variant="hero" center accessibilityRole="header" style={{ color: shop.white, fontSize: 40, lineHeight: 44 }}>
            {gain.reached ? 'Essa é por nossa conta!' : `+${format.points(gain.points)}`}
          </Text>
          <Text center weight={600} style={{ color: shop.white, fontSize: 17, lineHeight: 25 }}>
            {gain.reached && goal
              ? `Cartela completa.\nVocê ganhou: ${goal.name}.`
              : goal && missing > 0
                ? `Você tem ${format.integer(shown)}. Faltam ${format.integer(missing)} para o corte grátis.`
                : `Agora você tem ${format.points(shown)}.`}
          </Text>
        </View>
        {goal ? (
          <View
            accessible
            accessibilityLabel={`Cartela: ${format.points(gain.after)} de ${cost}`}
            style={{ flexDirection: 'row', gap: 5, width: '100%' }}
          >
            {now.map((v, i) => (
              <StampHit
                key={i}
                before={was[i] ?? 0}
                after={v}
                order={changed[i] ? changed.slice(0, i).filter(Boolean).length : -1}
              />
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ zIndex: 1, width: '100%', maxWidth: 440, gap: 10 }}>
        {gain.reached && goal ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => (onClose(), router.push(`/reward/${goal.reward_id}`))}
            style={[button, { backgroundColor: shop.white }]}
          >
            <Text weight={700} style={{ color: shop.wine, fontSize: 16 }}>
              Resgatar agora
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={[button, gain.reached ? null : { backgroundColor: shop.white }]}
        >
          <Text weight={700} style={{ color: gain.reached ? shop.white : shop.wine, fontSize: 16 }}>
            {gain.reached ? 'Deixar para depois' : 'Continuar'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Compara o saldo com o último visto neste aparelho e festeja cada crédito uma única vez. */
export function PointsCelebration({ home }: { home?: MyHome }) {
  const [gain, setGain] = useState<PointsGain | null>(null);
  const id = home?.customer.id;
  const wallet = home?.wallet;
  const cost = home?.goal?.points_cost;
  useEffect(() => {
    if (!id || !wallet) return;
    let live = true;
    const key = `pontos-vistos:${id}`;
    void (async () => {
      try {
        const seen = await AsyncStorage.getItem(key);
        if (!live || seen === String(wallet.total_earned)) return;
        await AsyncStorage.setItem(key, String(wallet.total_earned));
        // Primeira vez neste aparelho: só registra, para não festejar pontos antigos.
        const g = seen === null ? null : pointsGain(Number(seen), wallet, cost);
        if (g) setGain(g);
      } catch {
        // Sem armazenamento não há como saber o que é novo; melhor não festejar.
      }
    })();
    return () => {
      live = false;
    };
  }, [id, wallet, cost]);
  return (
    <Modal visible={gain !== null} animationType="fade" onRequestClose={() => setGain(null)} statusBarTranslucent>
      {gain ? <Panel gain={gain} goal={home?.goal ?? null} onClose={() => setGain(null)} /> : null}
    </Modal>
  );
}
