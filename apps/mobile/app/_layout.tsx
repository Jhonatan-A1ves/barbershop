import {
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '~/lib/session';
import { ThemeProvider, useTheme } from '~/ui';

void SplashScreen.preventAutoHideAsync();
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

function Navigator() {
  const { colors, name } = useTheme();
  const { session, ready } = useSession();
  const [fonts, fontError] = useFonts({ Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const loaded = ready && (fonts || Boolean(fontError));
  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return null;
  return (
    <>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        {/* As abas decidem sozinhas entre a Home e a tela de boas-vindas. */}
        <Stack.Screen name="(tabs)" />
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="reward/[id]" />
          <Stack.Screen name="redemption/[id]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="login" />
          <Stack.Screen name="otp" />
          <Stack.Screen name="signup" />
        </Stack.Protected>
        <Stack.Screen name="legal/[doc]" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ReducedMotionConfig mode={ReduceMotion.System} />
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <SessionProvider>
            <Navigator />
          </SessionProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
