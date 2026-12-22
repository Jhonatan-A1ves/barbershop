import { cardColors, radius, space } from '@barbershop/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Button, Screen, Text } from '~/ui';
import { Comb } from '~/ui/loyalty';

export default function Welcome() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [cuts, setCuts] = useState(reduced ? 10 : 0);
  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => setCuts(10), 350);
    return () => clearTimeout(t);
  }, [reduced]);
  return (
    <Screen
      footer={
        <View style={{ gap: space.xs }}>
          <Button title="Entrar com CPF" onPress={() => router.push('/login')} />
          <Button kind="ghost" title="Quero me cadastrar" onPress={() => router.push('/signup')} />
        </View>
      }
    >
      <View style={{ flex: 1, justifyContent: 'center', gap: space.xl, paddingVertical: space.lg }}>
        <LinearGradient
          colors={[cardColors.from, cardColors.to]}
          style={{
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: cardColors.edge,
            padding: 24,
            paddingBottom: 30,
            gap: 26,
          }}
        >
          <Text weight={800} style={{ color: cardColors.text }}>
            BARBERSHOP
          </Text>
          <Comb available={cuts * 10} cost={100} height={72} />
        </LinearGradient>
        <View style={{ gap: space.sm }}>
          <Text variant="hero" accessibilityRole="header" style={{ fontSize: 40, lineHeight: 44 }}>
            Dez cortes pagos, o próximo é por nossa conta.
          </Text>
          <Text tone="muted" style={{ fontSize: 16, lineHeight: 24 }}>
            Cada atendimento vira pontos. Troque por corte, bebidas e produtos quando quiser.
          </Text>
        </View>
      </View>
    </Screen>
  );
}
