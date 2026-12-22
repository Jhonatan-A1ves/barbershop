# Arquitetura

```text
App do cliente (Expo) ─┐                         ┌─ PostgREST ─ RLS ─ tabelas (leitura)
                       ├─ chave pública + JWT ───┼─ RPC ─ funções SQL transacionais (escrita)
Painel (React + Vite) ─┘                         └─ Edge Functions ─ service_role ─ Supabase Auth
```

- **Leitura**: consultas diretas, filtradas por RLS.
- **Escrita**: uma chamada RPC = uma transação. Venda, caixa, estoque e pontos mudam juntos ou não mudam.
- **Edge Functions**: só o que exige chave secreta. `customer-auth` (OTP, sessão, cadastro) e `staff-admin` (convites).
- **CRUD simples** (serviços, produtos, categorias, fornecedores, recompensas): tabela + RLS + trigger que audita e protege preço e pontos.

Realtime está desligado. O app consulta a cada 5 s apenas enquanto existe um resgate aberto; o dashboard, a cada 60 s.
