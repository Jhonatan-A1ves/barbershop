import { space } from '@barbershop/shared';
import { useRouter } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Screen, Text } from '~/ui';
import { ShopScene } from '~/ui/shop';

export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const scene = Math.max(300, Math.min(620, height * 0.62)) + insets.top;
  return (
    <Screen
      hero={
        <View style={{ height: scene }}>
          <ShopScene width={width} height={scene} top={insets.top + 12} />
        </View>
      }
      footer={
        <View style={{ gap: space.xs }}>
          <Button title="Entrar com CPF" onPress={() => router.push('/login')} />
          <Button kind="secondary" title="Quero me cadastrar" onPress={() => router.push('/signup')} />
        </View>
      }
    >
      <Text center tone="muted" style={{ fontSize: 17, lineHeight: 26 }}>
        Seus atendimentos viram pontos, e os pontos viram cortes.
      </Text>
    </Screen>
  );
}
