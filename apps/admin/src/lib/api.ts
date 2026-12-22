import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
export const isConfigured = Boolean(url && key);
export const supabase = createClient(url || 'http://localhost:54321', key || 'nao-configurado');

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function fail(error: PostgrestError): never {
  // Mensagens P0001/42501 são escritas por nós no banco; as demais viram um aviso genérico.
  if (error.code === '23505') throw new Error('Já existe um registro com estes dados.');
  throw new Error(
    error.code === 'P0001' || error.code === '42501'
      ? error.message.replace(/^new row violates.*/, 'Você não tem permissão para esta operação.')
      : 'Não foi possível concluir. Verifique os dados e a conexão.',
  );
}
export async function rpc<T = Row>(name: string, args?: Row): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) fail(error);
  return data as T;
}
type Query = PromiseLike<{ data: unknown; error: PostgrestError | null; count?: number | null }>;
export async function rows<T = Row>(query: Query): Promise<T[]> {
  const { data, error } = await query;
  if (error) fail(error);
  return data as T[];
}
export async function page<T = Row>(query: Query): Promise<{ rows: T[]; total: number }> {
  const { data, error, count } = await query;
  if (error) fail(error);
  return { rows: data as T[], total: count ?? 0 };
}
export const useRpc = <T = Row>(name: string, args?: Row, options: { enabled?: boolean; refetchInterval?: number } = {}) =>
  useQuery({ queryKey: [name, args], queryFn: () => rpc<T>(name, args), placeholderData: keepPreviousData, ...options });
export const useRows = <T = Row>(queryKey: unknown[], build: () => Query, enabled = true) =>
  useQuery({ queryKey, queryFn: () => rows<T>(build()), enabled });
export const usePage = <T = Row>(queryKey: unknown[], build: () => Query) =>
  useQuery({ queryKey, queryFn: () => page<T>(build()), placeholderData: keepPreviousData });

/** Mutação com aviso de sucesso, erro visível e atualização das telas. */
export function useAction<A = void, R = unknown>(fn: (args: A) => Promise<R>, success?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      if (success) toast.success(success);
      void client.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
export async function saveRow(table: string, id: string | undefined, values: Row) {
  const query = id
    ? supabase.from(table).update(values).eq('id', id).select('id')
    : supabase.from(table).insert(values).select('id');
  const result = await rows(query);
  // RLS filtra a linha em vez de falhar: nenhum retorno significa que nada foi alterado.
  if (result.length === 0) throw new Error('Você não tem permissão para esta operação.');
}
export async function upload(bucket: 'catalog' | 'branding', file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use uma imagem JPG, PNG ou WebP.');
  if (file.size > 3 * 1024 * 1024) throw new Error('A imagem precisa ter até 3 MB.');
  const path = `${crypto.randomUUID()}.${file.type.split('/')[1]}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  if (error) throw new Error('Não foi possível enviar a imagem.');
  return path;
}
export const imageUrl = (path: string) => supabase.storage.from('catalog').getPublicUrl(path).data.publicUrl;
