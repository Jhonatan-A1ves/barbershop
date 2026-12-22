# Segurança e LGPD

- **Menor privilégio**: as migrations revogam tudo e concedem item a item. Anônimos não executam nenhuma função do banco.
- **RLS** em todas as tabelas; permissões verificadas dentro de cada função.
- **CPF e telefone**: HMAC para busca exata e conteúdo cifrado (AES-256, pgcrypto). A API devolve só a versão mascarada. Ver o CPF completo exige permissão e fica auditado.
- **Escalonamento**: só administradores mexem em administradores; ninguém concede o que não tem; a unidade não fica sem administrador.
- **Auditoria**: só inserção, com responsável, antes/depois, justificativa e correlação.
- **Arquivos**: buckets com limite de tamanho e tipo. Avatares são privados.

## Antes de produção
1. **Chaves de PII**: `private.app_secrets` protege contra vazamento pela API, mas um dump completo do banco leva as chaves junto. Mova para o Supabase Vault ou KMS.
2. Definir razão social, encarregado (DPO) e revisar juridicamente os textos em `apps/mobile/app/legal`.
3. Configurar SMTP próprio, `ALLOWED_ORIGINS` e domínios de redirecionamento.
4. Teste de invasão externo no fluxo de login.

## Pedidos do titular
Configurações no app → painel, Configurações > Solicitações LGPD. Exportação e anonimização ficam na página do cliente. A anonimização apaga nome, CPF, telefone e conta; vendas e pontos ficam sem identificação.
