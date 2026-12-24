import { emblem, FLOOR, floorPath, shop } from '@barbershop/shared';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { Emblem3D } from './emblem';

/** Parede da Corte Fino com o emblema no centro. `top` é a altura já ocupada por outros elementos. */
export function ShopScene({ width, height, top }: { width: number; height: number; top: number }) {
  const wall = height - FLOOR;
  // Ocupa a largura, mas cabe inteiro entre o topo e o piso.
  const size = Math.min(520, width * 0.98, ((wall - top) * 0.97 * emblem.width) / emblem.height);
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, width, height, overflow: 'hidden' }}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={shop.mint} />
            <Stop offset="1" stopColor={shop.mintDeep} />
          </LinearGradient>
          <Pattern id="tiles" width={48} height={30} patternUnits="userSpaceOnUse">
            <Path d="M0 0H48M0 0V15M24 15V30M0 15H48" stroke={shop.grout} strokeWidth={2} opacity={0.65} />
          </Pattern>
        </Defs>
        <Rect width={width} height={wall} fill="url(#wall)" />
        <Rect width={width} height={wall} fill="url(#tiles)" />
        <Rect y={wall} width={width} height={FLOOR} fill="#FFFFFF" />
        <Path d={floorPath(width, wall)} fill={shop.ink} />
      </Svg>
      <Emblem3D width={size} left={(width - size) / 2} top={top + (wall - top - (size * emblem.height) / emblem.width) / 2} />
    </View>
  );
}
