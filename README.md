# BARBERSHOP

Gestão, fidelidade e cashback em pontos para barbearia: aplicativo do cliente (Android, iOS e web), painel da equipe e banco Supabase.

## Começar no Windows

Você precisa de Node 22.13+, Git, VS Code, Docker Desktop e Android Studio. No terminal do VS Code, dentro desta pasta:

```powershell
npm install
npm run doctor     # mostra o que falta no computador
npm run setup      # sobe o Supabase local, cria as chaves e os dados de demonstração
npm run dev        # painel + app
```

Em outro terminal: `npm run emulator` e, com o celular virtual aberto, pressione `a` no terminal do `npm run dev`.
Ou use **Terminal > Run Build Task** (Ctrl+Shift+B), que abre painel, emulador, app e códigos de login de uma vez.

| Onde | Endereço |
|---|---|
| Painel | http://localhost:5173 (acessos em `.local/acessos.txt`) |
| App web | http://localhost:8081 (CPF 123.456.789-09) |
| Banco (Studio) | http://localhost:54323 |
| E-mails locais | http://localhost:54324 |

O código de login do cliente aparece no mesmo terminal do app, na linha `CÓDIGO DE LOGIN`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Painel e app com atualização ao salvar |
| `npm run android` / `web` / `admin` | Cada parte separadamente |
| `npm run emulator` / `doctor` | Celular virtual / diagnóstico do Windows |
| `npm run otp` | Códigos de login do ambiente local |
| `npm run db:reset` | Recria o banco local (apaga os dados locais) |
| `npm run db:types` | Gera os tipos TypeScript do schema |
| `npm run lint` / `typecheck` / `test` / `build` | Verificações |

Estado atual, limitações e próximos passos: [docs/roadmap.md](docs/roadmap.md).
