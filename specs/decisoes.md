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
