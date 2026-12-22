# Estoque

Todo saldo nasce de `inventory_movements`. `stock_levels` guarda físico e reservado; disponível = físico − reservado. Nunca fica negativo.

| Origem | Físico | Reservado |
|---|---|---|
| Entrada, devolução | + | |
| Venda, perda, avaria, consumo | − | |
| Pedido de resgate | | +1 |
| Entrega do resgate | −1 | −1 |
| Cancelamento ou expiração | | −1 |

Inventário físico: conte os produtos desejados; diferenças viram movimentos `count`.
Lotes: produtos com "exigir lote" pedem lote e validade na entrada. O saldo por lote ainda não é controlado.
