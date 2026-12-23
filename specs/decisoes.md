# Decisões

Registre aqui cada desvio da spec ou escolha em detalhe pequeno. Uma linha por decisão, a mais recente embaixo.

| Data | Decisão | Motivo |
|---|---|---|
| 2026-12-23 | `npm run modelos` (scripts/baixar-modelos.mjs) só avisa que os modelos chegam na Tarefa 07; `npm run dev` já o chama. | Pedido da Tarefa 01; download real é da Tarefa 07. |
| 2026-12-23 | Electron 45.8.2 + `node:sqlite` confirmados no Windows 10 (Node 24.24, SQLite 3.54.1, sem flag). Mantida a versão 45. | Critério da Tarefa 01. |
| 2026-12-23 | Testes com `node:test` sobre o JS compilado pelo `tsc` (`npm run teste` compila e roda `dist/backend/test`). | Nest precisa de decorators; o `tsc` 7 os compila e evita um executor de testes extra. |
| 2026-12-23 | O token vai ao backend por mensagem do `parentPort` (`{tipo:'iniciar'}`), não por variável de ambiente nem argumento; o backend responde `{tipo:'pronto', porta}`. | Não deixar o token visível na linha de comando ou no ambiente do processo. |
| 2026-12-23 | A tela empacotada é servida pelo protocolo próprio `app://jarvis`, com CSP que só libera `127.0.0.1:<porta>`. O CORS do backend aceita só essa origem (no dev, a do Vite em `127.0.0.1:5173`). | Com `file://` a origem seria `null`, a mesma de iframes em sandbox de qualquer site. |
| 2026-12-23 | O IPC `jarvis:conexao` só responde à origem da própria tela, calculada como `protocolo//host` porque `URL.origin` vale `null` para `app://` no Node. | Bug achado no teste do app empacotado. |
| 2026-12-23 | Até a Tarefa 10 (bandeja), fechar o painel encerra o app e o backend. Nenhuma permissão (microfone etc.) é concedida por enquanto. | Bandeja e microfone são de tarefas futuras. |
| 2026-12-23 | Instalador sem ícone próprio (ícone padrão do Electron) e sem assinatura. | Ícone é da Tarefa 12; a assinatura é paga. |
| 2026-12-23 | `npm audit` acusa 10 avisos só em devDependencies (cadeia do electron-builder: tar, minimatch, semver, plist); nas dependencies de produção, 0. Não rodei `audit fix`. | Não entram no app instalado e o `fix` poderia trocar versões fixadas. |
| 2026-12-23 | `@types/node` na 24, a mesma linha do Node do Electron 45. | Tipos condizentes com o runtime. |
| 2026-12-23 | Backend compila com `rootDir: ..` e `outDir: ../dist`, incluindo `shared/`: sai `dist/backend/src`, `dist/backend/test` e `dist/shared` (incluído no `files` do instalador e limpo pelo `npm run teste`/`dev`). | `shared/` fica fora de `backend/` e é importado por backend e tela. |
| 2026-12-23 | Banco em `userData/jarvis.db`, modo WAL. O Electron passa `pastaDados` na mensagem `iniciar`. Nos testes, `:memory:` ou arquivo temporário. | Spec pede o arquivo em `app.getPath('userData')`; o backend não tem acesso ao `app`. |
| 2026-12-23 | Coluna interna `diaMensal` (como `excluidaEm`, nunca exposta) guarda o dia original da repetição mensal. | Sem ela, 31/01 → 28/02 → 28/03; com ela, volta a 31/03. |
| 2026-12-23 | `criadaEm`/`concluidaEm` em hora local `AAAA-MM-DDTHH:MM:SS`; `excluidaEm` com milissegundos para ordenar o desfazer. | Spec só diz "texto no fuso local". |
| 2026-12-23 | "Hora ainda não passou" inclui o minuto atual (14:00 às 14:00:30 é hoje). | Detalhe da regra de hora sem data. |
| 2026-12-23 | PATCH com `data: null` sem mandar `hora` limpa a hora também; hora sem data (no POST ou no PATCH) vira hoje/amanhã. | Hora sem dia não tem sentido e reaplicaria a regra, desfazendo o `null`. |
| 2026-12-23 | Rearmar o lembrete só quando data, hora ou antecedência mudam de valor (enviar o mesmo valor não rearma). | "Mudar" na spec. |
| 2026-12-23 | Ocorrência passada = momento (data+hora, ou o dia todo sem hora) antes de agora. Repetição sem data usa hoje como base. Concluir uma já concluída (ou reabrir uma pendente) é recusado com 400, para não criar ocorrência duplicada. Reabrir não apaga a próxima ocorrência já criada. | Regras de 5.1 sem esses detalhes. |
| 2026-12-23 | `POST /:id/concluir` devolve `{ tarefa, proxima }`; as outras rotas devolvem a tarefa; `DELETE` devolve a tarefa excluída; `desfazer` sem nada devolve 404. Erros: `{ statusCode, message }` em português. | A IA e o painel precisam saber da próxima ocorrência. |
| 2026-12-23 | Adiar (soneca) existe só no serviço (`adiar(id, minutos)`, 1 a 10080), sem rota: 5.2 não lista rota para isso. | Usado pelos lembretes (Tarefa 04) e pela IA. |
| 2026-12-23 | Campos desconhecidos no corpo (inclusive `excluidaEm`, `id`, `lembrarEm`) são recusados com 400. Descrição até 2000 caracteres; antecedência de 0 a 43200 min (30 dias). | Mensagem clara em vez de ignorar em silêncio. |
| 2026-12-23 | Ajustes padrão: usarIa true, modelo `openrouter/free`, modoEscuta `sempre`, microfone null (padrão do Windows), vozLigada true, velocidade 1 (0,5 a 2), tratamento "senhor", saudacao true, atalho `Ctrl+Shift+J`, iniciarComWindows true. `PATCH /api/config` já recusa modelo que não seja `openrouter/free` ou `*:free`. `temChave: false` e `usoIa {hoje: 0, limite: 50}` fixos até a Tarefa 06. | Seções 1, 3 e 6 da spec; custo zero. |
| 2026-12-23 | Botão provisório "Criar tarefa de teste" e lista simples na tela atual, no lugar de exigir o token no PowerShell. | O token só existe dentro do app; o painel de verdade chega na Tarefa 03 e substitui isso. |
