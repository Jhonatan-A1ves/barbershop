# Banco de dados

Dinheiro em centavos inteiros, pontos e quantidades inteiros, datas `timestamptz`, ids UUID.

| Área | Tabelas |
|---|---|
| Unidade e equipe | business_units, staff_members, roles, permissions, role_permissions, staff_roles, staff_permission_overrides |
| Clientes | customers, customer_phones, data_requests |
| Catálogo | categories, services, products, suppliers, rewards |
| Estoque | stock_locations, stock_levels, inventory_movements, purchase_orders, purchase_order_items, inventory_counts, inventory_count_items |
| Vendas | sales, sale_items, payments, payment_methods, cash_registers, cash_sessions, cash_movements |
| Fidelidade | loyalty_wallets, loyalty_transactions, loyalty_rules, redemptions |
| Plataforma | notifications, audit_logs, app_settings |
| Privado (fora da API) | customer_identities, phone_identities, otp_challenges, dev_otp_outbox, signup_attempts, app_secrets, environment |

## Diferenças em relação à lista sugerida
- `profiles`: removida; `customers` e `staff_members` já cumprem o papel.
- `product_categories` → `categories`, usada também por serviços.
- `product_variants`: removida; cada variação é um produto com SKU próprio até haver necessidade.
- `loyalty_reservations` e `inventory_reservations`: a linha em `redemptions` é a reserva; os ledgers registram `reserved_delta`. Uma fonte de verdade a menos para divergir.
- `otp_challenges`: em `private`, inacessível pela API.
- Novas: `stock_levels` (saldo travável), `payment_methods`, `staff_permission_overrides`, `data_requests`.

Triggers existem em dois casos: impedir edição de históricos e auditar o catálogo.

Migrations ficam em `supabase/migrations` e são aplicadas com `npm run db:reset` (local) ou `npx supabase db push` (remoto).
