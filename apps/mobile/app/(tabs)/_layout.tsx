import { Redirect, Tabs } from 'expo-router';
import { CalendarDays, Gift, House, UserRound, WalletCards } from 'lucide-react-native';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHome } from '~/lib/queries';
import { syncReminders } from '~/lib/reminders';
import { useSession } from '~/lib/session';
import { useTheme } from '~/ui';
import { PointsCelebration } from '~/ui/celebration';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const home = useHome().data;
  const reminders = home?.reminders;
  useEffect(() => {
    if (reminders) syncReminders(reminders).catch(() => {});
  }, [reminders]);
  if (!session) return <Redirect href="/welcome" />;
  const icon = (Icon: typeof House) =>
    function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
      return <Icon size={22} color={color as string} strokeWidth={focused ? 2.4 : 1.8} />;
    };
  return (
    <>
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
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
            fontFamily: 'Archivo-SemiBold',
            fontSize: 10.5,
            lineHeight: 16,
            letterSpacing: -0.4,
            marginHorizontal: -14,
          },
          tabBarLabelPosition: 'below-icon',
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icon(House) }} />
        <Tabs.Screen name="book" options={{ title: 'Reservar', tabBarIcon: icon(CalendarDays) }} />
        <Tabs.Screen name="rewards" options={{ title: 'Recompensas', tabBarIcon: icon(Gift) }} />
        <Tabs.Screen name="wallet" options={{ title: 'Carteira', tabBarIcon: icon(WalletCards) }} />
        {/* Aberta pela Carteira e pelo Perfil; não ocupa lugar na barra. */}
        <Tabs.Screen name="history" options={{ href: null }} />
        <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: icon(UserRound) }} />
      </Tabs>
      <PointsCelebration home={home} />
    </>
  );
}
