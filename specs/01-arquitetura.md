# Arquitetura

> Cópia literal da seção 4 do JARVIS-SPEC.md. Em caso de conflito, vale o JARVIS-SPEC.md.

## 4. Arquitetura

```
┌──────────────────────── Jarvis Script.exe ────────────────────────┐
│                                                                   │
│  Electron (main) ── bandeja, atalho, notificação, janelas, chave  │
│     │                                                             │
│     ├── Janela widget (React)   microfone e alto-falante          │
│     ├── Janela painel (React)   calendário, tarefas, ajustes      │
│     │         │  HTTP /api  +  WebSocket /ws                      │
│     └── utilityProcess: NestJS em 127.0.0.1:<porta livre>         │
│               ├── tarefas, lembretes, config  → SQLite            │
│               ├── assistente  → OpenRouter  (plano B: local)      │
│               └── voz         → sherpa-onnx (VAD, STT, TTS)       │
└───────────────────────────────────────────────────────────────────┘
```

### Pastas

```
jarvis-script/
  CLAUDE.md
  JARVIS-SPEC.md
  specs/                 criada na Tarefa 00
  .claude/skills/tarefa/SKILL.md
  shared/                tipos e funções de data usados pelos dois lados
  backend/src/           banco/ tarefas/ config/ assistente/ voz/
  backend/test/
  electron/              main.ts, preload.cts
  frontend/src/
  scripts/               baixar-modelos.mjs
  modelos/               baixada por script, fora do Git
  icones/
  executavel/            saída do build, fora do Git
```

Um `package.json` só. React, Vite, Electron e ferramentas ficam em `devDependencies`; Nest, `ws` e `sherpa-onnx-node` em `dependencies`, para o instalador levar só o necessário.

### Comandos

| Comando | Faz |
|---|---|
| `npm run dev` | Baixa os modelos se faltarem e abre o app com recarga automática |
| `npm run modelos` | Só baixa os modelos de voz (cerca de 175 MB, uma vez) |
| `npm run teste` | Testes automáticos |
| `npm run tipos` | Confere os tipos do backend e da tela |
| `npm run exe` | Gera o instalador em `executavel/` |

### Segurança

- O servidor escuta só em `127.0.0.1`, em porta livre.
- O Electron gera um token aleatório a cada abertura. Toda chamada a `/api` exige o cabeçalho `x-jarvis-token`; o WebSocket exige `?token=`. Sem isso, qualquer site aberto no navegador poderia mexer nas tarefas.
- Janelas com `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. A ponte é o `preload`.
- Permissão de microfone concedida apenas à origem do próprio app.
- A chave da OpenRouter é criptografada com `safeStorage` do Electron e entregue ao backend por mensagem entre processos. Nunca vai para o banco, para o log, para a tela nem para o Git.
