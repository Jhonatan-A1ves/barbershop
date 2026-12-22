# Autenticação

## Cliente: CPF + OTP
1. O app envia o CPF para a Edge Function `customer-auth`.
2. `otp_request` valida o CPF, aplica limites, invalida códigos anteriores e cria um desafio de 60 s. O código sai de `gen_random_bytes` e é guardado como HMAC.
3. A função entrega o código ao `OTPProvider`, em segundo plano. A resposta pública é igual para CPF ativo, pendente, bloqueado ou inexistente.
4. `otp_verify` consome o desafio. A sessão é emitida pelo Supabase Auth (`generateLink` + `verifyOtp`). Nenhum token é criado à mão.

Limites: 1 código a cada 60 s, 6 por hora por CPF, 30 por hora por IP, 5 erros por código, 10 erros por hora por CPF.

**Telefone mascarado**: aparece só depois do login e no painel. Mostrá-lo antes revelaria quais CPFs são clientes.

## Cadastro
O cadastro pelo app entra como `pending` e não recebe OTP. A equipe confere documento e telefone no balcão. Um CPF já existente não muda de telefone pelo app; a troca é presencial, auditada e encerra as sessões.

## Mock de OTP
Grava o código em `private.dev_otp_outbox`, lido por `npm run otp`. Três travas independentes: `APP_ENV=local`, endereço local do Supabase e `private.environment = 'local'` (o padrão é `production`; só `seed.sql` muda).

## WhatsApp
Implemente `send()` em `WhatsAppOTPProvider` e defina `OTP_PROVIDER=whatsapp`. Sem provedor, o login falha fechado.

## Equipe
E-mail e senha no Supabase Auth, por convite. Cadastro público desligado. O banco já sabe exigir MFA (`require_mfa_privileged`); falta a tela para cadastrar o segundo fator, então a chave fica desligada.

## Limitações
- CPF não prova identidade; a garantia vem da conferência presencial.
- O limite por IP depende do cabeçalho `x-forwarded-for` do proxy do Supabase. Confirme o comportamento em homologação.
- Tokens de acesso já emitidos valem até 1 h após bloqueio, mas o banco recusa as operações de clientes bloqueados na hora.
