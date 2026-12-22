// Prepara o ambiente local de ponta a ponta. Pode ser executado quantas vezes for preciso.
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { fail, localStack, run, supabase } from './local.mjs';
import { seedLocal } from './seed-local.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13))
  fail(`Node ${process.versions.node} encontrado. Instale o Node 22.13 ou mais novo: https://nodejs.org`);
if (run('docker', ['info'], { stdio: 'ignore' }).status !== 0)
  fail('O Docker não está respondendo. Abra o Docker Desktop, espere "Engine running" e rode npm run setup de novo.');

if (!existsSync('supabase/functions/.env')) copyFileSync('supabase/functions/.env.example', 'supabase/functions/.env');
console.log('→ Iniciando o Supabase local (a primeira vez baixa as imagens e pode demorar)');
if (supabase(['start'], { stdio: 'inherit' }).status !== 0)
  fail('O Supabase não iniciou. Veja a mensagem acima e docs/development.md.');

try {
  const stack = localStack();
  const url = stack.api.replace('127.0.0.1', 'localhost');
  writeFileSync('apps/mobile/.env', `EXPO_PUBLIC_SUPABASE_URL=${url}\nEXPO_PUBLIC_SUPABASE_KEY=${stack.publishable}\n`);
  writeFileSync('apps/admin/.env', `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_KEY=${stack.publishable}\n`);
  await seedLocal(stack);
} catch (e) {
  fail(e.message);
}
console.log(
  '\n✔ Pronto. Próximo passo: npm run dev\n  Painel   http://localhost:5173\n  App web  http://localhost:8081\n  Studio   http://localhost:54323\n  Acessos  .local/acessos.txt\n',
);
