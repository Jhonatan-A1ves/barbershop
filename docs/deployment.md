# Implantação

Nada foi publicado. Todos os passos exigem sua autorização.

1. Criar o projeto Supabase e fazer `npx supabase link`.
2. `npx supabase db push` (nunca com `--include-seed`). Confira: `select name from private.environment` deve ser `production`.
3. `npx supabase functions deploy` e secrets: `APP_ENV=production`, `OTP_PROVIDER=whatsapp`, `ADMIN_URL`, `ALLOWED_ORIGINS` e as credenciais do provedor.
4. No Auth: desligar cadastro público, configurar SMTP e URL de redirecionamento.
5. Primeiro administrador: convide pelo painel do Supabase e rode `select public.register_staff(null, '<id>', '<nome>', '<email>', 'admin')` no SQL Editor.
6. Painel e app web: `npm run build` e publicar `apps/admin/dist` e `apps/mobile/dist` com HTTPS e retorno para `index.html`.
7. Android e iOS: EAS Build (`npx eas build`). iOS exige conta Apple Developer. Ajuste os identificadores em `apps/mobile/app.json`.

## Backup e recuperação
- Plano com backup diário e, de preferência, recuperação pontual (PITR).
- Antes de cada migration: `npx supabase db dump -f backup.sql`.
- Guarde as chaves de `private.app_secrets` em cofre separado. Sem elas, CPF e telefone não podem ser lidos.
- Ensaie a restauração em homologação antes de abrir ao público.

## Checklist
- [ ] Pendências de docs/security.md
- [ ] WhatsApp aprovado e testado
- [ ] Textos legais revisados
- [ ] Fotos reais e catálogo da barbearia
- [ ] Teste em aparelhos físicos
- [ ] Restauração de backup ensaiada
