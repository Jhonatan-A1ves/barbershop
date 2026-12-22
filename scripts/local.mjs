import { spawnSync } from 'node:child_process';

const windows = process.platform === 'win32';
export function run(command, args, options = {}) {
  // No Windows, npx é um .cmd e precisa do shell. Os argumentos são sempre constantes deste repositório.
  return spawnSync(command, args, { encoding: 'utf8', shell: windows, ...options });
}
export const supabase = (args, options) => run('npx', ['supabase', ...args], options);

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
export function assertLocal(url) {
  if (!LOCAL.has(new URL(url).hostname))
    throw new Error(`Este script só funciona no Supabase local. Endereço recusado: ${new URL(url).hostname}`);
}
/** Endereços e chaves do Supabase local, lidos do CLI. */
export function localStack() {
  const result = supabase(['status', '-o', 'env']);
  const env = Object.fromEntries([...(result.stdout ?? '').matchAll(/^([A-Z0-9_]+)="?([^"\r\n]*)"?/gm)].map((m) => [m[1], m[2]]));
  const stack = {
    api: env.API_URL,
    db: env.DB_URL,
    publishable: env.PUBLISHABLE_KEY ?? env.ANON_KEY,
    secret: env.SECRET_KEY ?? env.SERVICE_ROLE_KEY,
  };
  if (!stack.api || !stack.db || !stack.publishable || !stack.secret)
    throw new Error('O Supabase local não está rodando. Abra o Docker Desktop e rode: npm run db:start');
  assertLocal(stack.api);
  assertLocal(stack.db);
  return stack;
}
export const fail = (message) => {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
};
