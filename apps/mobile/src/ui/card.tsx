import { format, goalProgress, shop, type MyHome } from '@barbershop/shared';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { Text } from '.';
import { face } from './art';
import { StampCard, useCountUp } from './loyalty';
import { useTilt } from './tilt';

const SHEEN = 170;

/** Cartão de fidelidade em 3D: inclina com o aparelho ou com o dedo, e um brilho corre por cima. */
export function LoyaltyCard({ home }: { home: MyHome }) {
  const { wallet, goal, customer, unit } = home;
  const [width, setWidth] = useState(0);
  const height = Math.max(214, Math.round(width / 1.586));
  const { push, reduced, handlers, sensor } = useTilt({ strength: 9, limit: 14, step: 9 });
  const enter = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    enter.set(reduced ? 1 : withDelay(200, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) })));
  }, [enter, reduced]);
  const body = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateY: `${push.value * 1.5 - (1 - enter.value) * 28}deg` },
      { rotateX: `${(1 - enter.value) * 10 - Math.abs(push.value) * 0.25}deg` },
    ],
  }));
  // Rosto e brilho andam mais que o cartão: é o que separa as camadas.
  const portrait = useAnimatedStyle(() => ({ transform: [{ translateX: push.value * 1.1 }] }));
  const sheen = useAnimatedStyle(() => ({
    transform: [{ translateX: -SHEEN + enter.value * (width * 0.62 + SHEEN) + push.value * (width / 26) }, { rotate: '18deg' }],
  }));
  const shown = useCountUp(wallet.available);
  const progress = goal ? goalProgress(wallet.available, goal.points_cost) : null;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: 214 }} {...handlers}>
      {sensor}
      {width ? (
        <Animated.View
          style={[
            {
              width,
              height,
              borderRadius: 16,
              overflow: 'hidden',
              backgroundColor: shop.wine,
              boxShadow: '0px 14px 26px rgba(26, 17, 19, 0.35)',
            },
            body,
          ]}
        >
          <Svg width={width} height={height} style={{ position: 'absolute' }}>
            <Defs>
              <LinearGradient id="card" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={shop.wineLight} />
                <Stop offset="0.55" stopColor={shop.wine} />
                <Stop offset="1" stopColor={shop.wineDeep} />
              </LinearGradient>
              <Pattern id="cardTiles" width={44} height={28} patternUnits="userSpaceOnUse">
                <Path d="M0 0H44M0 0V14M22 14V28M0 14H44" stroke={shop.white} strokeWidth={1.5} opacity={0.09} />
              </Pattern>
            </Defs>
            <Rect width={width} height={height} fill="url(#card)" />
            <Rect width={width} height={height} fill="url(#cardTiles)" />
          </Svg>
          <Animated.View style={[{ position: 'absolute', right: 20, top: 12 }, portrait]}>
            <Image
              source={face}
              accessible={false}
              alt=""
              resizeMode="contain"
              style={{ height: height - 74, width: (height - 74) * 0.55 }}
            />
          </Animated.View>
          <View style={{ flex: 1, padding: 20, justifyContent: 'space-between' }}>
            <View style={{ maxWidth: '68%' }}>
              <Text selectable={false} variant="heading" style={{ color: shop.white }}>
                {unit.name}
              </Text>
              <Text selectable={false} weight={600} numberOfLines={1} style={{ color: shop.rose }}>
                {customer.full_name}
              </Text>
            </View>
            <View accessible accessibilityLabel={`Você tem ${format.points(wallet.available)}`} style={{ maxWidth: '68%' }}>
              <Text selectable={false} variant="hero" style={{ color: shop.white, fontSize: 54, lineHeight: 56 }}>
                {format.integer(shown)}
              </Text>
              <Text selectable={false} weight={600} style={{ color: shop.white }}>
                {wallet.available === 1 ? 'ponto' : 'pontos'}
                {wallet.reserved > 0 ? `, ${wallet.reserved} em reserva` : ''}
              </Text>
            </View>
            {goal ? <StampCard available={wallet.available} cost={goal.points_cost} size={26} /> : null}
          </View>
          <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', top: -height * 0.3, height: height * 1.6, width: SHEEN }, sheen]}
          >
            <Svg width={SHEEN} height={height * 1.6}>
              <Defs>
                <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={shop.white} stopOpacity={0} />
                  <Stop offset="0.5" stopColor={shop.white} stopOpacity={0.2} />
                  <Stop offset="1" stopColor={shop.white} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width={SHEEN} height={height * 1.6} fill="url(#sheen)" />
            </Svg>
          </Animated.View>
        </Animated.View>
      ) : null}
      {progress ? (
        <Text weight={600} style={{ marginTop: 18 }}>
          {progress.reached
            ? 'Seu corte grátis está liberado.'
            : `Faltam ${format.points(progress.missing)} para o corte grátis.`}
        </Text>
      ) : null}
    </View>
  );
}
