# Jarvis Script

Assistente de tarefas por voz, em português, que roda em segundo plano no Windows e não custa nada.
Electron + React/Vite/TS (tela) + NestJS em `utilityProcess` (backend em 127.0.0.1) + SQLite (`node:sqlite`)
+ `sherpa-onnx-node` (VAD, fala para texto, texto para fala, offline) + OpenRouter grátis (plano B: interpretador local).
Spec completa: `JARVIS-SPEC.md`. Arquivos de trabalho: `specs/`.

## Como trabalhar
1. Uma tarefa por vez, na ordem de `specs/tarefas/`. Não adiante trabalho de tarefas futuras.
2. Cada tarefa termina com algo que o Vitor consegue ver ou ouvir funcionando.
3. Só declare pronta depois de rodar as verificações. O que você não puder verificar (microfone, som): diga e escreva o roteiro para o Vitor.
4. No fim de cada tarefa: atualize `specs/PROGRESSO.md`, faça um commit (`tarefa NN: resumo`) e pare.
5. Itens **[testado]** foram validados na prática: siga como estão. Desvio só com motivo em `specs/decisoes.md`.
6. Spec errada ou ambígua num ponto que muda o resultado: pergunte. Detalhe pequeno: escolha, registre em `specs/decisoes.md` e siga.
7. Código, nomes de domínio, interface e commits em português do Brasil.

## Regras do produto
- **Custo zero:** nada pago, sem cartão, sem teste que expira. Recusar modelos OpenRouter que não sejam `openrouter/free` ou `*:free`.
- **Nunca fica mudo:** sem internet, sem chave ou sem cota de IA, os comandos principais seguem funcionando (interpretador local).
- **Nunca mente:** ação que falhou é dita como falha. Jamais confirmar o que não aconteceu.
- **Áudio não sai do computador:** só o texto vai para a IA. O que foi ouvido sem "Jarvis" é descartado, sem gravar nem logar.
- **Não trava:** reconhecer e gerar voz nunca congela a tela.

## Comandos
| Comando | Faz |
|---|---|
| `npm run dev` | Baixa os modelos se faltarem e abre o app com recarga automática |
| `npm run modelos` | Só baixa os modelos de voz (~175 MB, uma vez) |
| `npm run teste` | Testes automáticos |
| `npm run tipos` | Confere os tipos do backend e da tela |
| `npm run exe` | Gera o instalador em `executavel/` |

## Armadilhas [testado]
- `sherpa-onnx-node` fixo em **exatamente `1.13.8`** (2.x removeu o conversor de fonemas; a voz Piper para).
- `tar` na versão **7** (a 8 mudou a API).
- NestJS 12 é ESM: `"type": "module"`, `module: NodeNext`, importações com `.js`. `sherpa-onnx-node` é CommonJS: `createRequire`.
- No Electron: `enableExternalBuffer: false` em `generateAsync(...)` e `vad.front(false)`.
- Só APIs assíncronas: `OfflineTts.createAsync`, `OfflineRecognizer.createAsync`, `generateAsync`, `decodeAsync`.
- Empacotamento: `asarUnpack: ["node_modules/sherpa-onnx-*/**"]` e `npmRebuild: false`.
- Validado no Electron 45 (Node 24) em Linux; Windows é confirmado na Tarefa 01. TypeScript 7, Vite 8, React 19, Node >= 22.13 para desenvolver.
- Descartados, não volte a eles: Web Speech API (erro `network` no Electron), Picovoice Porcupine, `better-sqlite3`, voz na nuvem.
- OpenRouter grátis: 50 pedidos/dia, 20/min. **Um pedido por comando**, sem tool calling em várias rodadas.

## Segurança (resumo; detalhes em specs/01-arquitetura.md)
- Servidor só em `127.0.0.1`, porta livre. Token aleatório por abertura: cabeçalho `x-jarvis-token` em `/api`, `?token=` no `/ws`.
- Janelas com `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; ponte pelo preload.
- Chave OpenRouter com `safeStorage`, entregue ao backend por IPC. Nunca no banco, log, tela ou Git.

## Mapa de specs/
- `00-visao.md`: produto, regras, escopo, tecnologia, limites da OpenRouter, armadilhas (seções 2 e 3).
- `01-arquitetura.md`: diagrama, pastas, comandos, segurança (seção 4).
- `02-contratos.md`: dados e regras de tarefa, API HTTP, WebSocket, voz, IA, interpretador local (seção 5).
- `03-interface.md`: cores, letra, widget, painel, ajustes (seção 6).
- `tarefas/NN-*.md`: uma tarefa por arquivo, com critérios em caixas `[ ]`.
- `PROGRESSO.md`: situação de cada tarefa. `decisoes.md`: data, decisão, motivo.
- Execute uma tarefa com `/tarefa NN`, em conversa limpa (`/clear` antes).
