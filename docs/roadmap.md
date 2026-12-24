# Situação e próximos passos

| Fase | Situação |
|---|---|
| 1 Ambiente | Funcionando no Windows |
| 2 Design system | Pronto |
| 3 Supabase | Pronto e rodando no Supabase local |
| 4 Autenticação | Pronta com mock. Falta WhatsApp e tela de MFA |
| 5 Fidelidade | Pronta |
| 6 Gestão comercial | Pronta |
| 7 Resgates | Pronta. Câmera depende do suporte do navegador; leitor USB e digitação funcionam sempre |
| 8 Administração | Pronta |
| Agenda, avaliações e planos | Prontos. Falta conferir o lembrete em aparelho físico |
| 9 Qualidade | Parcial: faltam emulador, leitor de tela e testes de interface no repositório |
| 10 Produção | Documentada, não executada |

## Pendências
- Foto de perfil no app (bucket e regras prontos, sem tela) e troca do logo.
- Saldo por lote e alerta de validade.
- Bônus de aniversário, limites por cliente e expiração de pontos.
- Tipos gerados do schema: rodar `npm run db:types` com o Supabase no ar.
- Push remoto e WhatsApp. O lembrete local já funciona sem eles.
- Cobrança automática de assinatura e pagamento pelo app (serviço pago, depende de autorização).
- Cancelar um plano já usado, com devolução parcial.

## Futuro, fora do escopo atual
Múltiplas unidades, comissões, clube VIP, indicação de amigos, pagamento online, Pix integrado, emissão fiscal, integração contábil, gestão financeira e aplicativo da equipe.
O schema já carrega `unit_id`; faltaria a escolha de unidade nas telas.
