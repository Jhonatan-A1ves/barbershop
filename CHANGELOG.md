# Mudanças

## Em andamento
- O código de login aparece no terminal do app e sobrevive a `db:reset`. O app usa sempre o endereço da rede real, não o do WSL ou Docker.
- Dados reais da Corte Fino: nome, serviços, preços, pontos e bebidas, em migration própria. Equipe local só com o proprietário.
- App em desenvolvimento usa o endereço do Metro para achar o Supabase, em vez de depender de `10.0.2.2`, e mostra no terminal a causa de falhas de conexão.

## 0.1.0 (22/12/2026)
- Monorepositório, VS Code, scripts do Windows e CI.
- Design system escuro e claro, aplicativo do cliente (15 telas) e painel (18 módulos).
- Banco com ledger de pontos, estoque por movimentações, PDV, caixa, resgates, RBAC, RLS, auditoria e LGPD.
- Login por CPF + OTP com provedor de desenvolvimento.
- 46 testes automatizados.
