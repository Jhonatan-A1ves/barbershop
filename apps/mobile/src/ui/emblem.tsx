import {
  emblem,
  emblemHead,
  emblemParts,
  emblemPose,
  frameOpacity,
  partAngle,
  restPose,
  type EmblemPart,
  type EmblemPose,
} from '@barbershop/shared';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { PanResponder, Platform, View, type ImageSourcePropType } from 'react-native';
import Animated, {
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

const frames: ImageSourcePropType[] = [
  require('@barbershop/shared/assets/emblem/00.webp'),
  require('@barbershop/shared/assets/emblem/01.webp'),
  require('@barbershop/shared/assets/emblem/02.webp'),
  require('@barbershop/shared/assets/emblem/03.webp'),
  require('@barbershop/shared/assets/emblem/04.webp'),
  require('@barbershop/shared/assets/emblem/05.webp'),
  require('@barbershop/shared/assets/emblem/06.webp'),
  require('@barbershop/shared/assets/emblem/07.webp'),
  require('@barbershop/shared/assets/emblem/08.webp'),
  require('@barbershop/shared/assets/emblem/09.webp'),
  require('@barbershop/shared/assets/emblem/10.webp'),
  require('@barbershop/shared/assets/emblem/11.webp'),
  require('@barbershop/shared/assets/emblem/12.webp'),
  require('@barbershop/shared/assets/emblem/13.webp'),
  require('@barbershop/shared/assets/emblem/14.webp'),
  require('@barbershop/shared/assets/emblem/15.webp'),
  require('@barbershop/shared/assets/emblem/16.webp'),
];
const images: Record<EmblemPart['image'], [piece: ImageSourcePropType, shadow: ImageSourcePropType]> = {
  blade: [require('@barbershop/shared/assets/emblem/blade.webp'), require('@barbershop/shared/assets/emblem/blade-shadow.webp')],
  handle: [
    require('@barbershop/shared/assets/emblem/handle.webp'),
    require('@barbershop/shared/assets/emblem/handle-shadow.webp'),
  ],
  scissor: [
    require('@barbershop/shared/assets/emblem/scissor.webp'),
    require('@barbershop/shared/assets/emblem/scissor-shadow.webp'),
  ],
};

function Frame({ index, pose }: { index: number; pose: SharedValue<EmblemPose> }) {
  const style = useAnimatedStyle(() => ({ opacity: frameOpacity(index, pose.value.turn) }));
  return (
    <Animated.Image
      source={frames[index]!}
      fadeDuration={0}
      resizeMode="stretch"
      style={[{ position: 'absolute', width: '100%', height: '100%' }, style]}
    />
  );
}

/** Navalha ou metade da tesoura, girando no próprio pino. A sombra gira junto, mas cai sempre para o mesmo lado. */
function Part({ part, shadow, pose, k }: { part: EmblemPart; shadow?: boolean; pose: SharedValue<EmblemPose>; k: number }) {
  const { key, mirror, at } = part;
  const pad = shadow ? part.pad : 0;
  const [px, py] = [part.pivot[0] + pad, part.pivot[1] + pad];
  const style = useAnimatedStyle(() => {
    // Quem está mais atrás se desloca mais: é o que dá profundidade quando a cabeça vira.
    const depth = (emblem.rest - pose.value.turn) * 0.9 * k;
    return { transform: [{ translateX: depth }, { rotate: `${partAngle(key, pose.value)}deg` }, { scaleX: mirror ? -1 : 1 }] };
  });
  return (
    <Animated.Image
      source={images[part.image][shadow ? 1 : 0]}
      fadeDuration={0}
      resizeMode="stretch"
      style={[
        {
          position: 'absolute',
          left: (at[0] - px + (shadow ? 9 : 0)) * k,
          top: (at[1] - py + (shadow ? 22 : 0)) * k,
          width: (part.width + pad * 2) * k,
          height: (part.height + pad * 2) * k,
          transformOrigin: [px * k, py * k, 0],
        },
        style,
      ]}
    />
  );
}

/** Lê a gravidade: inclinar o aparelho para os lados gira o emblema. Só existe montado com a tela em uso. */
function Tilt({ tilt }: { tilt: SharedValue<number> }) {
  const { sensor } = useAnimatedSensor(SensorType.GRAVITY, { interval: 32 });
  useAnimatedReaction(
    () => sensor.value.x,
    (x) => {
      // Amortecido para não tremer com a mão.
      tilt.set((now) => now + (Math.max(-1, Math.min(1, x / 5)) * 7 - now) * 0.16);
    },
  );
  return null;
}

/**
 * Emblema 3D da barbearia. Cada peça se move no seu ritmo (ver `emblemPose`); inclinar o celular ou arrastar o dedo
 * vira a cabeça, fecha uma navalha e abre a tesoura. Parado com movimento reduzido e fora da tela.
 */
export function Emblem3D({ left, top, width }: { left: number; top: number; width: number }) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const clock = useSharedValue(0);
  const tilt = useSharedValue(0);
  const drag = useSharedValue(0);
  const k = width / emblem.width;
  const loop = useFrameCallback((f) => {
    clock.set((now) => now + Math.min(64, f.timeSincePreviousFrame ?? 0));
  }, false);
  useEffect(() => {
    loop.setActive(focused && !reduced);
    return () => loop.setActive(false);
  }, [focused, reduced, loop]);
  const pose = useDerivedValue<EmblemPose>(() => {
    if (reduced) return restPose;
    const p = emblemPose(clock.value);
    const push = tilt.value + drag.value;
    return {
      turn: p.turn + push,
      left: p.left + Math.max(0, -push) * 4,
      right: p.right + Math.max(0, push) * 4,
      snip: p.snip + Math.min(9, Math.abs(push)),
    };
  });
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Só o arrasto horizontal é do emblema; o vertical continua rolando a tela.
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
        onPanResponderMove: (_, g) => {
          drag.set(Math.max(-9, Math.min(9, g.dx / 14)));
        },
        onPanResponderRelease: () => {
          drag.set(withSpring(0, { damping: 9, stiffness: 70 }));
        },
        onPanResponderTerminate: () => {
          drag.set(withSpring(0, { damping: 9, stiffness: 70 }));
        },
      }),
    [drag],
  );
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Barbearia Corte Fino"
      {...(reduced ? {} : pan.panHandlers)}
      style={{ position: 'absolute', left, top, width, height: emblem.height * k }}
    >
      {Platform.OS !== 'web' && !reduced && focused ? <Tilt tilt={tilt} /> : null}
      {emblemParts.map((p) => (
        <Part key={`${p.key}-sombra`} part={p} shadow pose={pose} k={k} />
      ))}
      {emblemParts.map((p) => (
        <Part key={p.key} part={p} pose={pose} k={k} />
      ))}
      <View
        style={{
          position: 'absolute',
          left: emblemHead.x * k,
          top: emblemHead.y * k,
          width: emblemHead.width * k,
          height: emblemHead.height * k,
        }}
      >
        {frames.map((_, i) => (
          <Frame key={i} index={i} pose={pose} />
        ))}
      </View>
    </View>
  );
}
