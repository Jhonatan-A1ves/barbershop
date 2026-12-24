import { itemArt, type ItemArt } from '@barbershop/shared';
import { Image, type ImageSourcePropType } from 'react-native';

const art: Record<ItemArt, ImageSourcePropType> = {
  cut: require('@barbershop/shared/assets/items/cut.webp'),
  beard: require('@barbershop/shared/assets/items/beard.webp'),
  brow: require('@barbershop/shared/assets/items/brow.webp'),
  beer: require('@barbershop/shared/assets/items/beer.webp'),
  soda: require('@barbershop/shared/assets/items/soda.webp'),
  bottle: require('@barbershop/shared/assets/items/bottle.webp'),
  product: require('@barbershop/shared/assets/items/product.webp'),
  gift: require('@barbershop/shared/assets/items/gift.webp'),
};
export const face: ImageSourcePropType = require('@barbershop/shared/assets/emblem/face.webp');

/** Ilustração 3D do serviço ou produto. O texto ao lado já diz o que é, então o leitor de tela a ignora. */
export const ItemPicture = ({ name, kind, size }: { name: string; kind?: string; size: number }) => (
  <Image source={art[itemArt(name, kind)]} accessible={false} alt="" resizeMode="contain" style={{ width: size, height: size }} />
);
