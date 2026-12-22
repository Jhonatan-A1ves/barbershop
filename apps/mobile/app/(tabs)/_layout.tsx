import { Redirect, Tabs } from 'expo-router';
import { Gift, History, House, UserRound, WalletCards } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '~/lib/session';
import { useTheme } from '~/ui';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  if (!session) return <Redirect href="/welcome" />;
  const icon = (Icon: typeof House) =>
    function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
      return <Icon size={22} color={color as string} strokeWidth={focused ? 2.4 : 1.8} />;
    };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom + 6,
        },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: {
          fontFamily: 'Manrope_600SemiBold',
          fontSize: 11,
          lineHeight: 16,
          letterSpacing: -0.2,
          marginHorizontal: -8,
        },
        tabBarLabelPosition: 'below-icon',
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icon(House) }} />
      <Tabs.Screen name="wallet" options={{ title: 'Carteira', tabBarIcon: icon(WalletCards) }} />
      <Tabs.Screen name="rewards" options={{ title: 'Recompensas', tabBarIcon: icon(Gift) }} />
      <Tabs.Screen name="history" options={{ title: 'Histórico', tabBarIcon: icon(History) }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: icon(UserRound) }} />
    </Tabs>
  );
}
