# Testes

`npm test` roda 47 testes. Os de banco usam PostgreSQL real, com papéis, RLS e concorrência de verdade. Os números 1 a 23, 25, 26 e 27 da especificação aparecem no nome dos testes; o 24 é `scripts/check-bundle.mjs`, executado em `npm run build`.

## Verificado em 22/12/2026
- Lint, typecheck, testes e builds (painel, web e pacote Android do Metro).
- App web e painel percorridos em navegador automatizado, sem erros no console: login por OTP, resgate, venda, entrega, ajuste, preço, estorno, permissões e tema.
- Três regras foram quebradas de propósito para confirmar que os testes falham.

Esse percurso usou PostgreSQL real com um adaptador no lugar das APIs do Supabase.

## Ainda não verificado
- Supabase completo (Auth, PostgREST, Edge Runtime, Storage): primeira execução em `npm run setup`.
- Emulador Android, iOS e scripts PowerShell.
- Testes de interface automatizados no repositório.
