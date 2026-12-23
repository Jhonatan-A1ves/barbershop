import { createClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const configured = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const isConfigured = Boolean(configured && supabaseKey);
/**
 * No celular (virtual ou físico), "localhost" é o próprio aparelho. Em desenvolvimento usamos o endereço
 * por onde o Metro já entregou o app, que comprovadamente alcança o computador; 10.0.2.2 fica de reserva.
 */
function resolveUrl() {
  if (!configured) return 'http://localhost:54321';
  if (!__DEV__ || Platform.OS === 'web') return configured;
  const metroHost = /^(\d{1,3}(?:\.\d{1,3}){3}):/.exec(Constants.expoConfig?.hostUri ?? '')?.[1];
  const host = metroHost && metroHost !== '127.0.0.1' ? metroHost : Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return configured.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, `//${host}`);
}
export const supabaseUrl = resolveUrl();

/** SecureStore limita cada valor a ~2 KB; a sessão é gravada em partes. */
const CHUNK = 1800;
const secureStorage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.includes(null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    const count = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(count));
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`));
    await SecureStore.deleteItemAsync(`${key}.n`);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
};

export const supabase = createClient(supabaseUrl, supabaseKey || 'nao-configurado', {
  auth: {
    ...(Platform.OS === 'web' ? {} : { storage: secureStorage }),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) =>
    state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
  );
}

export class ApiError extends Error {
  code: string;
  retryAfter?: number;
  constructor(message: string, code: string, retryAfter?: number) {
    super(message);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}
const OFFLINE = 'Sem conexão com a barbearia. Verifique a internet e tente de novo.';

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (!error) return data as T;
  const known = error.code === 'P0001' || error.code === '42501';
  throw new ApiError(known ? error.message : OFFLINE, error.hint || error.code || 'network');
}

export async function customerAuth<T>(body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/customer-auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: supabaseKey },
      body: JSON.stringify(body),
    });
  } catch (e) {
    // Só em desenvolvimento e sem dados do cliente: mostra no terminal do Metro por que a conexão falhou.
    if (__DEV__) console.warn(`[servidor] ${supabaseUrl} não respondeu: ${e instanceof Error ? e.message : String(e)}`);
    throw new ApiError(OFFLINE, 'network');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(data.message ?? 'Não foi possível concluir agora.', data.error ?? 'unavailable', data.retry_after);
  return data as T;
}
