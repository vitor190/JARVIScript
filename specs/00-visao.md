# Visão e tecnologia

> Cópia literal da seções 2 e 3 do JARVIS-SPEC.md. Em caso de conflito, vale o JARVIS-SPEC.md.

## 2. O produto

O Vitor fala com o computador e o computador responde falando.

> **Vitor:** "Jarvis, qual a tarefa que eu tenho que fazer hoje?"
> **Jarvis:** "Para hoje, senhor, há duas tarefas: às 15 e 30, entregar relatório; e estudar NoSQL."

### O que ele faz

- Fica em segundo plano: um **widget flutuante** sempre visível no canto da tela e um ícone na bandeja do Windows.
- Acorda ao ouvir "Jarvis", ao clicar no widget ou com o atalho `Ctrl+Shift+J`.
- Entende o pedido com IA, executa a ação e responde em voz alta.
- Tem um **painel** com calendário, lista de tarefas, conversa e ajustes.
- Avisa os lembretes na hora certa, por voz e por notificação do Windows.
- Guarda tudo no próprio computador.
- É distribuído como instalador `.exe`.

### Regras que valem para o projeto inteiro

| Regra | O que significa |
|---|---|
| **Custo zero** | Nenhum serviço pago, nenhum cartão, nenhum teste grátis que expira. O código recusa modelos da OpenRouter que não sejam `openrouter/free` ou terminados em `:free`. |
| **Nunca fica mudo** | Sem internet, sem chave ou com o limite da IA esgotado, os comandos principais continuam funcionando. |
| **Nunca mente** | Se uma ação falhar, a voz diz que falhou. Jamais confirma o que não aconteceu. |
| **Áudio não sai do computador** | Só o texto do pedido vai para a IA. O que foi ouvido sem a palavra "Jarvis" é descartado sem ser gravado nem registrado em log. |
| **Não trava** | Reconhecer e gerar voz nunca congela a tela. |

### Fora do escopo da versão 1

Google Agenda, celular, controle do computador (abrir programas), vários usuários, instalador para macOS ou Linux, atualização automática.

## 3. Decisões de tecnologia

| Parte | Escolha | Por quê |
|---|---|---|
| Casca do app | **Electron** + `electron-builder` | Vira `.exe`, tem bandeja, atalho global, janela sempre visível e notificação. |
| Tela | **React + Vite + TypeScript** | Pedido do projeto. |
| Backend | **NestJS + TypeScript** em `127.0.0.1` | Pedido do projeto. Roda num `utilityProcess` do Electron, separado da tela. |
| Banco | **SQLite via `node:sqlite`** | Já vem no Node do Electron. Dispensa compilar módulo nativo no Windows. **[testado]** |
| Ouvir (fala para texto) | **`sherpa-onnx-node`** com modelo NeMo FastConformer em português | Roda offline e em cerca de meio segundo para uma frase, em 2 núcleos de CPU. **[testado]** |
| Falar (texto para fala) | **`sherpa-onnx-node`** com a voz Piper `pt_BR-faber-medium` | Masculina, brasileira, offline. **[testado]** |
| Saber quando alguém fala | **Silero VAD**, pelo mesmo `sherpa-onnx-node` | Uma dependência só para toda a voz. **[testado]** |
| Palavra "Jarvis" | *Hotword* do próprio reconhecedor + comparação tolerante | Ver 5.4. **[testado]** |
| IA | **OpenRouter**, modelo `openrouter/free` | Escolhe sozinho um modelo grátis disponível. |

### Alternativas descartadas (não volte a elas)

- **Web Speech API** (`webkitSpeechRecognition`): dá erro `network` dentro do Electron.
- **Picovoice Porcupine**: o plano gratuito foi anunciado como encerrado em 30/06/2026.
- **`better-sqlite3`**: exige recompilar para o Electron.
- **Serviços de voz na nuvem**: custam ou têm período de teste, e mandariam o áudio para fora.

### Limites da OpenRouter grátis

- 20 pedidos por minuto e **50 por dia** (1.000 para quem já comprou US$ 10 em créditos). A contagem zera à meia-noite UTC, 21h em Brasília.
- Consequência de projeto: **cada comando gasta um único pedido**. Não use *tool calling* em várias rodadas. Mande as tarefas no contexto e receba fala + ações num JSON só.
- Parte dos provedores grátis pode usar os textos para treinar modelos. O painel deve avisar isso em Ajustes e permitir desligar a IA.

### Versões e armadilhas conhecidas [testado]

- `sherpa-onnx-node`: fixe **exatamente `1.13.8`**. A versão 2.x removeu o conversor de fonemas e a voz Piper para de funcionar.
- `tar`: use a versão **7**. A 8 mudou a API.
- NestJS 12 é ESM. Use `"type": "module"`, `module: NodeNext` e importações com `.js`. O `sherpa-onnx-node` é CommonJS: carregue com `createRequire`.
- No Electron, passe `enableExternalBuffer: false` em `generateAsync(...)` e `vad.front(false)`.
- Use as versões assíncronas: `OfflineTts.createAsync`, `OfflineRecognizer.createAsync`, `generateAsync`, `decodeAsync`.
- No empacotamento: `asarUnpack: ["node_modules/sherpa-onnx-*/**"]` e `npmRebuild: false`.
- Voz, SQLite e empacotamento foram validados no Electron 45 (Node 24), em Linux; no Windows, quem confirma é a Tarefa 01. Demais versões de partida: TypeScript 7, Vite 8, React 19 e Node 22.13 ou superior para desenvolver.
