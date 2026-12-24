# Mudanças

## Em andamento
- Comemoração quando os pontos caem: o carimbo bate na cartela e, ao completar a meta, a tela festeja e oferece o resgate. O app se atualiza sozinho a cada 30 segundos.
- Cartão de fidelidade em 3D na Carteira.
- Ilustrações 3D próprias de serviços, bebidas e produtos, no app e em Nova venda.
- Painel redesenhado: menu com 10 assuntos em vez de 21 itens (as telas viram abas), página Hoje com o próximo cliente e a régua do dia, fundo menta com cartões brancos, Nova venda com ícones e total em destaque.
- Emblema próprio da Corte Fino em 3D na abertura, na Home, no login do painel e nos ícones: rosto em alto contraste, faixa com o nome, navalhas que abrem no pino e tesoura que corta, cada peça com seu movimento. Reage à inclinação do celular, ao dedo e ao mouse.
- Home sem chamada de reserva no topo: o nome da barbearia é o destaque, e o próximo horário aparece logo abaixo dos pontos.
- Identidade nova no app e no painel: parede de azulejo, piso xadrez, vinho e a navalha. Fonte Archivo larga. Tema claro por padrão.
- Agenda: o cliente marca e cancela pelo app; o painel mostra o dia, marca no balcão, bloqueia horários e manda cobrar no PDV.
- Lembrete de horário: aviso no aparelho e na lista de notificações do app.
- Pesquisa de satisfação depois do pagamento, com página de avaliações e alerta de nota baixa.
- Pacotes e assinaturas: criados no painel, vendidos e usados no PDV, acompanhados no app.
- Exportação e anonimização da LGPD incluem agenda, avaliações e planos.
- O código de login aparece no terminal do app e sobrevive a `db:reset`. O app usa sempre o endereço da rede real, não o do WSL ou Docker.
- Dados reais da Corte Fino: nome, serviços, preços, pontos e bebidas, em migration própria. Equipe local só com o proprietário.
- App em desenvolvimento usa o endereço do Metro para achar o Supabase, em vez de depender de `10.0.2.2`, e mostra no terminal a causa de falhas de conexão.

## 0.1.0 (22/12/2026)
- Monorepositório, VS Code, scripts do Windows e CI.
- Design system escuro e claro, aplicativo do cliente (15 telas) e painel (18 módulos).
- Banco com ledger de pontos, estoque por movimentações, PDV, caixa, resgates, RBAC, RLS, auditoria e LGPD.
- Login por CPF + OTP com provedor de desenvolvimento.
- 46 testes automatizados.
