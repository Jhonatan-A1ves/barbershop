// Cria a equipe de demonstração pela API oficial do Supabase Auth e gera 60 dias de histórico.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { assertLocal, fail, localStack } from './local.mjs';

const team = [
  ['Marina Gestora', 'admin@demo.local', 'admin'],
  ['Caio Navalha', 'barbeiro1@demo.local', 'barber'],
  ['Téo Tesoura', 'barbeiro2@demo.local', 'barber'],
  ['Lia Atendimento', 'atendente@demo.local', 'attendant'],
];

export async function seedLocal(stack) {
  assertLocal(stack.api);
  assertLocal(stack.db);
  const admin = createClient(stack.api, stack.secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const db = new pg.Client({ connectionString: stack.db });
  await db.connect();
  try {
    const { rows } = await db.query('select count(*)::int as n from public.staff_members');
    if (rows[0].n > 0) return console.log('→ Dados de demonstração já existem');
    // Senha aleatória por máquina: nada fixo no repositório.
    const password = `Aa1${randomBytes(9).toString('base64url')}`;
    for (const [name, email, role] of team) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw new Error(`Não foi possível criar ${email}: ${error.message}`);
      await db.query('select public.register_staff(null, $1, $2, $3, $4)', [data.user.id, name, email, role]);
    }
    await db.query(readFileSync(new URL('../supabase/demo-history.sql', import.meta.url), 'utf8'));
    if (!existsSync('.local')) mkdirSync('.local');
    writeFileSync(
      '.local/acessos.txt',
      `Dados de demonstração, só para este computador.\n\nPainel (http://localhost:5173)\n${team.map(([, email, role]) => `  ${email}  (${role})`).join('\n')}\n  Senha de todos: ${password}\n\nAplicativo do cliente\n  CPF 123.456.789-09\n  O código aparece com: npm run otp\n`,
    );
    console.log('→ Equipe e histórico de demonstração criados');
  } finally {
    await db.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await seedLocal(localStack());
  } catch (e) {
    fail(e.message);
  }
}
