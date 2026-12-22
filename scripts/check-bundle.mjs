// Teste obrigatório 24: nenhum segredo pode chegar aos pacotes do navegador ou do aplicativo.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const problems = [];
let files = 0;
for (const dir of ['apps/admin/dist', 'apps/mobile/dist']) {
  if (!existsSync(dir)) {
    problems.push(`${dir} não existe: rode npm run build`);
    continue;
  }
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!/\.(js|html|css|json|map|hbc)$/.test(name)) continue;
    files++;
    const text = readFileSync(join(dir, name), 'latin1');
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(text)) problems.push(`${name}: chave sb_secret_`);
    if (/postgres(ql)?:\/\/[^\s"']+:[^\s"']+@/.test(text)) problems.push(`${name}: endereço do banco com senha`);
    for (const [, payload] of text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
      if (Buffer.from(payload, 'base64url').toString().includes('service_role')) problems.push(`${name}: token service_role`);
    }
  }
}
if (problems.length) {
  console.error(problems.map((p) => `✖ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`✔ Nenhum segredo em ${files} arquivos de distribuição`);
