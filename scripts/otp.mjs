// Mostra os códigos do MockOTPProvider. Lê só o banco local. Já roda junto com o app;
// use `npm run otp` se quiser um terminal separado.
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { assertLocal, localStack } from './local.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Acompanha a caixa local para sempre: se o banco parar ou for recriado, espera e reconecta. */
export async function watchCodes(getUrl, print = console.log) {
  const shown = new Set();
  let warned = false;
  for (;;) {
    let db;
    try {
      const url = getUrl();
      assertLocal(url);
      db = new pg.Client({ connectionString: url });
      db.on('error', () => {}); // queda de conexão é tratada no catch da próxima consulta
      await db.connect();
      print('Códigos de login: aguardando. Peça o código no app e ele aparece aqui.');
      warned = false;
      for (;;) {
        const { rows } = await db.query(
          `select id, phone_masked, code, created_at from private.dev_otp_outbox where created_at > now() - interval '60 seconds' order by id`,
        );
        for (const r of rows) {
          // Depois de um db:reset os ids recomeçam; por isso a chave inclui o horário.
          const key = `${r.id}@${r.created_at.toISOString()}`;
          if (shown.has(key)) continue;
          shown.add(key);
          print(`\n  >>> CÓDIGO DE LOGIN: ${r.code}   (${r.phone_masked}, vale 60 segundos)\n`);
        }
        await wait(1000);
      }
    } catch {
      if (!warned) print('Códigos de login: banco local fora do ar. Rode npm run db:start; eu reconecto sozinho.');
      warned = true;
      await db?.end().catch(() => {});
      await wait(3000);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await watchCodes(() => localStack().db);
