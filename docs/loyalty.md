# Fidelidade

`loyalty_transactions` é o histórico imutável; `loyalty_wallets` é o saldo, sempre igual à soma do histórico (há teste).

| Movimento | Saldo | Reservado |
|---|---|---|
| Crédito por venda ou promocional | + | |
| Reserva | | + |
| Liberação | | − |
| Resgate | − | − |
| Estorno, compensação | − | |
| Ajuste | ± | |

Disponível = saldo − reservado.

**Estorno com pontos já usados**: retira o que estiver disponível e registra o restante em `debt`. Próximos créditos quitam a pendência primeiro.

**Campanhas**: multiplicador por período, criado desligado. Se duas coincidirem, vale a maior.

**Validade**: pontos não expiram. O tipo `expiration` existe no ledger, mas a rotina só deve ser criada junto de uma política comunicada aos clientes.
