# Tarefa 01: Esqueleto que já vira .exe

## Texto da tarefa
**Objetivo:** provar cedo que Electron, Nest e React conversam e que o instalador funciona no Windows.
**Fazer:** `package.json` com os comandos da seção 4; Nest no `utilityProcess` com `GET /api/saude`; token; painel com o texto "Jarvis no ar" vindo da API; instância única; `electron-builder` com instalador NSIS em português, por usuário.
**Pronto quando:** `npm run dev` abre a janela; chamada sem token recebe 401; `npm run exe` gera o instalador; fechar o app encerra todos os processos.
**Vitor testa:** instala o `.exe` e abre. O aviso azul do SmartScreen é esperado, porque o app não tem assinatura digital (que é paga): *Mais informações, Executar assim mesmo*.

## Specs que ela usa
- `specs/01-arquitetura.md` (inteiro: diagrama, pastas, comandos, segurança).
- `specs/00-visao.md`, seção "Versões e armadilhas conhecidas".

### Trechos essenciais
- Um `package.json` só. React, Vite, Electron e ferramentas em `devDependencies`; Nest, `ws` e `sherpa-onnx-node` em `dependencies`.
- Comandos: `dev`, `modelos`, `teste`, `tipos`, `exe` (nesta tarefa, `modelos` pode ser um script que só avisa que chega na Tarefa 07; registre em decisoes.md).
- NestJS 12 é ESM: `"type": "module"`, `module: NodeNext`, importações com `.js`.
- Servidor só em `127.0.0.1`, porta livre. Token aleatório a cada abertura; `/api` exige cabeçalho `x-jarvis-token`; o WebSocket exige `?token=`.
- Janelas com `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Ponte pelo `preload`.
- Empacotamento: `asarUnpack: ["node_modules/sherpa-onnx-*/**"]` e `npmRebuild: false`. Saída em `executavel/`.
- Versões de partida: Electron 45 (Node 24), TypeScript 7, Vite 8, React 19, Node >= 22.13 para desenvolver.

## Arquivos previstos
- `package.json`, `tsconfig*.json`, `vite.config.ts`, `electron-builder` (config no package.json ou `electron-builder.yml`)
- `electron/main.ts`, `electron/preload.cts`
- `backend/src/main.ts`, `backend/src/app.module.ts`, `backend/src/saude/…`, guarda de token
- `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/App.tsx`
- `backend/test/token.test.ts` (ou equivalente)

## Passos
1. Criar `package.json` (`"type": "module"`) com scripts e dependências; instalar.
2. Backend Nest mínimo: escuta em `127.0.0.1:0`, informa a porta ao processo principal por mensagem; guarda global que exige `x-jarvis-token`; `GET /api/saude`.
3. `electron/main.ts`: `requestSingleInstanceLock`; gera token (crypto); inicia o backend com `utilityProcess.fork`, passando o token; espera a porta; abre o painel.
4. `preload.cts` expõe à tela a porta/endereço e o token pelo `contextBridge`.
5. Tela React: chama `/api/saude` com o token e mostra "Jarvis no ar".
6. Garantir que, ao sair, o `utilityProcess` é encerrado.
7. `electron-builder`: alvo NSIS, `oneClick: false` ou por usuário (`perMachine: false`), idioma português, saída `executavel/`.
8. Teste automático: chamada sem token → 401; com token → 200.
9. Rodar `npm run tipos`, `npm run teste`, `npm run dev`, `npm run exe`.

## Pronto quando
- [x] `npm run dev` abre a janela com "Jarvis no ar" vindo da API
- [x] chamada sem token recebe 401 (teste automático)
- [x] abrir uma segunda instância só foca a primeira
- [x] `npm run exe` gera o instalador NSIS em português, por usuário, em `executavel/` (gerado e app empacotado testado; a instalação pelo assistente fica para o Vitor)
- [x] fechar o app encerra todos os processos (conferir no Gerenciador de Tarefas / `tasklist`)
- [x] `npm run tipos` e `npm run teste` passam
- [x] confirmado que Electron 45 + `node:sqlite` disponível funcionam no Windows (anotar em decisoes.md se precisar de outra versão)
