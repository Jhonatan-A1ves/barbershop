import { useIsFocused } from 'expo-router';
import { useMemo } from 'react';
import { PanResponder, Platform } from 'react-native';
import {
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

/** Lê a gravidade: inclinar o aparelho para os lados move a peça. Só existe montado com a tela em uso. */
function Sensor({ tilt, strength }: { tilt: SharedValue<number>; strength: number }) {
  const { sensor } = useAnimatedSensor(SensorType.GRAVITY, { interval: 32 });
  useAnimatedReaction(
    () => sensor.value.x,
    (x) => {
      // Amortecido para não tremer com a mão.
      tilt.set((now) => now + (Math.max(-1, Math.min(1, x / 5)) * strength - now) * 0.16);
    },
  );
  return null;
}

/** Inclinação do aparelho mais arrasto do dedo, somados em `push`. Zero com movimento reduzido. */
export function useTilt({ strength, limit, step }: { strength: number; limit: number; step: number }) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const tilt = useSharedValue(0);
  const drag = useSharedValue(0);
  const push = useDerivedValue(() => (reduced ? 0 : tilt.value + drag.value));
  const pan = useMemo(() => {
    const back = () => {
      drag.set(withSpring(0, { damping: 9, stiffness: 70 }));
    };
    return PanResponder.create({
      // Só o arrasto horizontal é da peça; o vertical continua rolando a tela.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
      onPanResponderMove: (_, g) => {
        drag.set(Math.max(-limit, Math.min(limit, g.dx / step)));
      },
      onPanResponderRelease: back,
      onPanResponderTerminate: back,
    });
  }, [drag, limit, step]);
  return {
    push,
    reduced,
    focused,
    handlers: reduced ? {} : pan.panHandlers,
    sensor: Platform.OS !== 'web' && !reduced && focused ? <Sensor tilt={tilt} strength={strength} /> : null,
  };
}
