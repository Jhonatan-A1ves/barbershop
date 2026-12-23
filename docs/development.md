# Desenvolvimento no Windows

## Preparação
1. Docker Desktop aberto, com "Engine running".
2. Android Studio aberto ao menos uma vez, até o fim do assistente (instala o SDK).
3. `npm install`, `npm run doctor`, `npm run setup`.

`npm run doctor` configura `ANDROID_HOME` e o PATH do seu usuário quando encontra o SDK. Reabra o VS Code depois.

## Ver mudanças ao vivo
`Ctrl+Shift+B` abre tudo. Edite `apps/mobile/app/(tabs)/index.tsx` e salve: o Fast Refresh atualiza o emulador. No painel, o Vite atualiza o navegador.

## Problemas comuns
| Sintoma | O que fazer |
|---|---|
| `setup` diz que o Docker não responde | Abra o Docker Desktop e espere iniciar |
| Porta 54321 ou 54322 ocupada | Outro projeto Supabase está rodando: `npx supabase stop` na pasta dele |
| App sem conexão no celular | O app usa o mesmo endereço do Metro (`exp://<IP>:8081`) na porta 54321. O terminal mostra `[servidor] ... não respondeu` com a causa. Confira se o Supabase está no ar e se o firewall libera a porta |
| Celular físico | Use a mesma rede Wi-Fi do computador; o endereço é descoberto sozinho |
| "Expo Go incompatível" | Aceite a instalação da versão pedida, ou `npx expo start -c` em `apps/mobile` |
| Mudou `.env` | Reinicie `npm run dev` |
| Emulador não cria o celular | Crie um Pixel pelo Virtual Device Manager do Android Studio, com o nome Barbershop |

## Testes de banco
`npm test` cria e recria apenas o banco `barbershop_test` dentro do PostgreSQL local. O Supabase precisa estar rodando.
