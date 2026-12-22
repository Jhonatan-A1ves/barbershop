// Mostra os códigos do MockOTPProvider. Lê só o banco local; deixe aberto enquanto testa o login.
import pg from 'pg';
import { fail, localStack } from './local.mjs';

try {
  const db = new pg.Client({ connectionString: localStack().db });
  await db.connect();
  let last = 0;
  console.log('Aguardando códigos de acesso. Ctrl+C para sair.\n');
  for (;;) {
    const { rows } = await db.query(
      `select id, phone_masked, code, created_at from private.dev_otp_outbox where id > $1 and created_at > now() - interval '60 seconds' order by id`,
      [last],
    );
    for (const r of rows) {
      last = Number(r.id);
      console.log(`${r.created_at.toLocaleTimeString('pt-BR')}  ${r.phone_masked}  código ${r.code}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
} catch (e) {
  fail(e.message);
}
