# Jarvis Script: spec para o Claude Code

Assistente de tarefas por voz, em português, que roda em segundo plano no Windows e não custa nada.

> **Vitor, para começar:**
> 1. Crie uma pasta vazia chamada `jarvis-script` e coloque este arquivo dentro.
> 2. Abra o Claude Code nessa pasta e mande: `Leia o JARVIS-SPEC.md e execute a Tarefa 00.`
> 3. Depois, uma tarefa por vez, sempre em conversa limpa: `/clear` e então `/tarefa 01`, `/tarefa 02`, e assim por diante.

O resto deste documento é dirigido a você, Claude Code.

---

## 1. Como trabalhar neste projeto

1. Execute **uma tarefa por vez**, na ordem da seção 7. Não adiante trabalho de tarefas futuras.
2. Cada tarefa termina com algo que o Vitor consegue **ver ou ouvir funcionando**.
3. Só declare uma tarefa pronta depois de rodar as verificações dela. Se algo não puder ser verificado por você (microfone, som), diga isso e escreva o roteiro para o Vitor testar.
4. No fim de cada tarefa: atualize `specs/PROGRESSO.md`, faça um commit e **pare**.
5. Os itens marcados com **[testado]** foram validados na prática antes desta spec. Siga-os como estão. Se precisar desviar, explique o motivo em `specs/decisoes.md`.
6. Se a spec estiver errada ou ambígua num ponto que muda o resultado, pergunte antes. Em detalhes pequenos, escolha, registre em `specs/decisoes.md` e siga.
7. Código, nomes de domínio, interface e commits em português do Brasil.

---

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

---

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

---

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

---

## 5. Contratos

### 5.1 Dados

```ts
type Prioridade = 'baixa' | 'normal' | 'alta';
type Repeticao = 'nenhuma' | 'diaria' | 'dias_uteis' | 'semanal' | 'mensal';

// Datas sempre no fuso local, como texto: data AAAA-MM-DD, hora HH:MM.
interface Tarefa {
  id: number;
  titulo: string;
  descricao: string;
  data: string | null;
  hora: string | null;
  prioridade: Prioridade;
  repeticao: Repeticao;
  lembreteMin: number | null;  // antecedência em minutos; 0 = na hora; null = sem lembrete
  lembrarEm: string | null;    // AAAA-MM-DDTHH:MM, calculado
  lembradoEm: string | null;
  status: 'pendente' | 'concluida';
  criadaEm: string;
  concluidaEm: string | null;
}
```

A tabela tem também `excluidaEm` (exclusão reversível, nunca exposta). Outras tabelas: `mensagens` (autor, texto, fonte, em) e `config` (chave, valor em JSON). Controle a versão do banco com `PRAGMA user_version` e migrações em lista. O arquivo fica em `app.getPath('userData')`.

**Regras de tarefa**

- Hora sem data: hoje, se ainda não passou; senão, amanhã.
- Tarefa nova com hora e sem falar de lembrete: `lembreteMin = 0`. Sem hora: `null`.
- Lembrete em tarefa sem hora toca às 09:00 do dia.
- Se a antecedência já passou mas o compromisso não, avisa na hora do compromisso.
- Mudar data, hora ou antecedência arma o lembrete de novo.
- Adiar (soneca) muda só `lembrarEm`.
- Concluir tarefa que repete cria a próxima ocorrência, pulando as que ficaram no passado. Mensal no dia 31 cai no último dia do mês mais curto.
- Título de 1 a 200 caracteres. Recuse data inexistente (31/02) e hora inválida com mensagem clara.

### 5.2 API HTTP

| Método e rota | Uso |
|---|---|
| `GET /api/tarefas?de=&ate=` | Lista por período; sem filtro, todas |
| `POST /api/tarefas` | Cria |
| `PATCH /api/tarefas/:id` | Altera só os campos enviados; `null` limpa data ou hora |
| `POST /api/tarefas/:id/concluir` e `/reabrir` | Muda o status |
| `DELETE /api/tarefas/:id` e `POST /api/tarefas/desfazer` | Exclui e recupera a última |
| `GET /api/config`, `PATCH /api/config` | Ajustes, `temChave` e uso da IA no dia |
| `POST /api/config/testar-chave` | Consulta `GET https://openrouter.ai/api/v1/key` |
| `GET`, `POST`, `DELETE /api/conversa` | Histórico, pedido digitado e limpeza |

### 5.3 WebSocket `/ws`

**Da janela para o backend:** quadros binários com áudio PCM 16 bits, mono, 16 kHz; e JSON: `ativar`, `parar`, `mudo {valor}`, `fimFala {fala}`, `erroMic {texto}`.

**Do backend para as janelas:**

| Evento | Conteúdo |
|---|---|
| `estado` | `carregando`, `dormindo`, `ouvindo`, `pensando`, `falando` ou `mudo`, com `detalhe` |
| `transcricao` | O que ele entendeu |
| `resposta` | Texto e `fonte`: `ia`, `local` ou `sistema` |
| `audio` | `fala` (id), `wav` em base64, `ultimo` |
| `falaSistema` | Texto, quando a voz própria não carregou: a janela usa `speechSynthesis` |
| `pararAudio`, `tarefas`, `config`, `aviso` | Interromper a fala, recarregar dados, mostrar aviso |

### 5.4 Voz

**Modelos** (GitHub, `https://github.com/k2-fsa/sherpa-onnx/releases/download`). Confira o SHA-256 depois de baixar.

| Uso | Caminho | SHA-256 |
|---|---|---|
| VAD | `/asr-models/silero_vad.onnx` | `9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6` |
| Ouvir | `/asr-models/sherpa-onnx-nemo-transducer-stt_pt_fastconformer_hybrid_large_pc-int8.tar.bz2` | `870714949ac14c5a81a14e9f87f3e5e1bc81b127e23daff40c935de690a91bd2` |
| Falar | `/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2` | `7add3f923ad6bc25ca8a192805fd1a64d1b3893e4611c4a9719545a825039a83` |

O `tar` do Windows nem sempre abre `.bz2`: extraia em Node, com `unbzip2-stream` para um `.tar` temporário e depois `tar.x({ file, cwd })`. O caminho interno muda de pacote para pacote, então **procure os arquivos pelo nome** depois de extrair, sem confiar em `strip`. A extração leva cerca de um minuto; mostre progresso.

**Configuração do reconhecedor [testado]**

```js
{
  modelConfig: {
    transducer: { encoder, decoder, joiner },   // *.int8.onnx
    tokens, modelType: 'nemo_transducer',
    modelingUnit: 'bpe', bpeVocab, numThreads: 2,
  },
  decodingMethod: 'modified_beam_search', maxActivePaths: 4,
  hotwordsFile, hotwordsScore: 3,               // 5 já estraga a transcrição
}
```

- `hotwordsFile`: um texto com a linha `Jarvis`.
- `bpeVocab`: gerado a partir do `tokens.txt`. Cada linha `<token> <n>` vira `<token>\t-<n>`, sem o `<blk>`. Corte no **último** espaço, porque há tokens com espaço.
- Acrescente 0,4 s de silêncio antes e depois do trecho: melhora muito o acerto de falas curtas.
- VAD: `threshold 0.5`, `minSilenceDuration 0.7`, `minSpeechDuration 0.25`, `maxSpeechDuration 20`, `windowSize 512`, buffer de 60 s.

**Palavra de ativação.** Mesmo com a *hotword*, o reconhecedor às vezes erra. Compare sem acentos e sem maiúsculas, só nas 4 primeiras palavras ou na última:

| Deve acordar (saídas reais do modelo) | Não pode acordar |
|---|---|
| Jarvis, Jarviso, Jarvisto, Jarvisz, Jervis, Jávis | Eu já vi esse filme ontem. |
| Já avis, … / Já avise quais são… / Já vis | Já avisei o João sobre a festa. |
| Só a palavra: Tervis, Gravis, Chaves, Ei Braves | As chaves estão em cima da mesa. |
| Que horas são, Jarvis? | Já é isso mesmo, pode fechar. / Já vi. |

**Estados da conversa**

```
carregando → dormindo ──"Jarvis" / clique / atalho──▶ ouvindo ──pedido──▶ pensando ──▶ falando ─┐
                ▲                                        │ 8 s em silêncio                      │
                └────────────────────────────────────────┴──────────────────────────────────────┘
```

- "Jarvis, faça tal coisa" numa frase só: vai direto para *pensando*.
- Só "Jarvis": responde "Sim, senhor?" e passa a *ouvindo*.
- Resposta terminada em `?` a um pedido falado: volta a *ouvindo*, sem exigir o nome de novo.
- Em *falando* e *pensando*, ignore o microfone, e por mais 250 ms depois da fala, para ele não ouvir a si mesmo.
- Clique ou atalho durante a fala: interrompe e passa a *ouvindo*.
- "Deixa pra lá", "esquece", "cancela" em *ouvindo*: encerra sem chamar a IA.
- Se a janela não avisar o fim da fala, siga sozinho após a duração do áudio + 2,5 s.

**Texto para a voz.** Antes de sintetizar, remova marcação e emojis e escreva por extenso: `15:30` → "15 e 30", `9h` → "9 horas", `00:00` → "meia-noite", `25/12` → "25 de dezembro". Gere frase por frase, para a primeira tocar logo.

### 5.5 IA

Um `POST https://openrouter.ai/api/v1/chat/completions` por comando, com limite de 25 s.

**Mensagem de sistema**, montada a cada pedido, contém:
- personalidade: educado, calmo, objetivo, humor discreto; trata a pessoa pelo `tratamento` dos ajustes ("senhor");
- data, hora e os próximos 14 dias com o dia da semana (modelos pequenos erram essa conta);
- tarefas pendentes (até 60) e concluídas hoje, uma por linha em JSON, com `id`;
- aviso de que o texto vem de reconhecimento de voz e pode ter palavras trocadas ("dezennove", "no eskele" = NoSQL);
- regras: `fala` com até 3 frases curtas, sem lista nem emoji; usar só ids da lista; nunca inventar tarefa; excluir só com pedido claro; na dúvida, perguntar em vez de agir.

Envie também as últimas 6 mensagens dos últimos 10 minutos.

**Resposta esperada**

```json
{
  "fala": "Anotado, senhor. Dentista amanhã às 15:00.",
  "acoes": [
    { "tipo": "criar", "id": null, "titulo": "Ligar para o dentista", "descricao": null,
      "data": "2026-12-24", "hora": "15:00", "prioridade": null, "repeticao": null,
      "lembreteMin": 0, "minutos": null }
  ]
}
```

`tipo`: `criar`, `atualizar`, `concluir`, `reabrir`, `excluir`, `adiar` (usa `minutos`), `desfazer`. `null` = não mencionado; `""` em data ou hora = apagar.

**Tratamento**

- Peça `response_format: json_schema`. Com erro 400 ou 404, repita uma vez sem ele e lembre disso.
- Aceite JSON puro, dentro de bloco de código, com texto em volta ou depois de `<think>…</think>`.
- Valide tudo pelas mesmas regras da API. Se uma ação falhar, substitua a fala por "Não consegui fazer isso" e o motivo.
- 429 com `per-day` na mensagem: não tente de novo até a próxima meia-noite UTC. Outro 429: espere 60 s.
- Sem chave, sem rede, tempo esgotado ou resposta inválida: use o interpretador local e mostre um `aviso` na tela, sem falar dele em voz alta.

### 5.6 Interpretador local (plano B)

Função pura `interpretar(texto, contexto) → { fala, acoes } | null`, no mesmo formato da IA. Considere hoje = quarta-feira, 23/12/2026, 14:00:

| Frase | Resultado |
|---|---|
| me lembra de ligar pro dentista amanhã às três da tarde | criar "Ligar pro dentista", 24/12, 15:00 |
| cria uma tarefa: estudar NoSQL na sexta-feira às dezenove e trinta | criar "Estudar NoSQL", 25/12, 19:30 |
| me lembra daqui a 10 minutos de tirar o bolo do forno | criar "Tirar o bolo do forno", 23/12, 14:10 |
| me lembre de tomar água todo dia às 9h | criar "Tomar água", 09:00, diária |
| anota aí: pagar o aluguel dia 5 | criar "Pagar o aluguel", 05/01/2027 |
| marca a tarefa entregar relatório como concluída | concluir |
| apaga a tarefa do dentista | excluir |
| muda o dentista para sexta às 10h | atualizar, 25/12, 10:00 |
| adia 15 minutos | adiar a última lembrada |
| qual a tarefa que eu tenho que fazer hoje? | resumo do dia, citando as atrasadas |
| o que tenho marcado esta semana? / qual a próxima tarefa? | resumos |
| que horas são? / que dia é hoje? | resposta direta |
| qual a capital da França? | `null` |

Trate também: depois de amanhã, "25/12", "dia vinte e cinco de janeiro", meio-dia, "8 e meia da manhã", "daqui a uma hora e meia", "toda segunda". Hora de 1 a 6 sem período = tarde. A busca de tarefa pelo nome tolera pequenos erros de transcrição.

---

## 6. Interface

**Ideia:** a agenda de um mordomo, sóbria e quente. **Não** imite a interface dos filmes: nada de HUD azul, reator, círculos de ficção científica ou logotipos. O projeto deve ter identidade própria.

- **Cores:** verde-garrafa profundo no fundo (`#14201F`), superfície `#1B2A28`, linhas `#2C3F3C`, texto `#E8EFE9`, texto secundário `#93A8A1`, latão como cor de voz e ação (`#F2B65A`), coral só para atraso (`#EF7B5A`).
- **Letra:** Instrument Sans (`@fontsource-variable/instrument-sans`), embutida no app. Horários em destaque com algarismos tabulares.
- **Elemento marcante:** o anel de voz em latão, que reage ao volume real do microfone e da fala. Todo o resto fica quieto.
- Sem rótulos em maiúsculas, sem gradiente decorativo, sem animação de entrada. Respeite `prefers-reduced-motion`. Foco de teclado visível e uso completo pelo teclado.

**Widget** (sem moldura, transparente, sempre no topo, fora da barra de tarefas)

- Em repouso: só o anel, cerca de 96 px. Em conversa: abre um balão com o que foi entendido e a resposta.
- Clique: falar. Clique duplo: abrir o painel. Botão direito: menu. Arrastável; lembra a posição e volta para a tela se o monitor sumir.
- Cada estado tem aparência distinta **e** texto para leitor de tela.

**Painel** (1080 × 720, redimensionável)

```
┌ Jarvis   ○ dormindo      [ Escreva um pedido…            ] [falar] ┐
│ Agenda │ Conversa │ Ajustes                                        │
├──────────────────────────────────────────┬─────────────────────────┤
│  dezembro de 2026            ‹ hoje ›    │ quarta-feira, 23        │
│  seg  ter  qua  qui  sex  sáb  dom       │ 15:30  Entregar rel. ○  │
│   …títulos das tarefas em cada dia…      │ sem hora  NoSQL      ○  │
│                                          │ + Nova tarefa           │
│                                          │ Atrasadas · Sem data    │
└──────────────────────────────────────────┴─────────────────────────┘
```

- Fechar o painel não encerra o app; ele continua na bandeja.
- Telas vazias dizem o que fazer: "Nada marcado. Diga: Jarvis, me lembra de…".
- Erros dizem o problema e a solução: "O Windows bloqueou o microfone. Abra Configurações, Privacidade, Microfone e permita aplicativos da área de trabalho."

**Ajustes:** chave da OpenRouter (com botão Testar e passo a passo), usar IA, modelo, pedidos usados hoje (de 50), modo de escuta (*sempre atento* ou *só pelo atalho*), microfone, voz ligada, velocidade, tratamento, saudação ao abrir, atalho, iniciar com o Windows, limpar conversa.

---

## 7. Tarefas

Formato: **Objetivo**, **Fazer**, **Pronto quando**, **Vitor testa**.

### Tarefa 00: Preparar o terreno
**Objetivo:** transformar esta spec em arquivos de trabalho. Não escreva código do app.
**Fazer:**
1. `git init` e `.gitignore` (`node_modules`, `dist`, `modelos`, `executavel`, `.env`).
2. `specs/00-visao.md` (seções 2 e 3), `specs/01-arquitetura.md` (seção 4), `specs/02-contratos.md` (seção 5), `specs/03-interface.md` (seção 6). Copie o conteúdo inteiro, sem resumir: os valores exatos importam.
3. `specs/tarefas/01-esqueleto.md` até `12-executavel.md`, um por tarefa. Em cada um: o texto da tarefa, os trechos dos contratos que ela usa, os arquivos previstos, os passos em ordem e os critérios como lista de caixas `[ ]`.
4. `specs/PROGRESSO.md`: tabela com tarefa, situação (a fazer, em andamento, pronta), data e observação.
5. `specs/decisoes.md`: vazio, com o formato *data, decisão, motivo*.
6. `CLAUDE.md`, com no máximo 80 linhas: o que é o projeto, as regras da seção 1, as cinco regras do produto, os comandos, as armadilhas da seção 3 e o mapa de `specs/`.
7. `.claude/skills/tarefa/SKILL.md`, exatamente assim:

```markdown
---
name: tarefa
description: Executa uma tarefa do projeto Jarvis Script pelo número
disable-model-invocation: true
---
Execute a tarefa $ARGUMENTS do projeto.

1. Leia specs/PROGRESSO.md. Se uma tarefa anterior não estiver pronta, avise e pare.
2. Leia o arquivo da tarefa em specs/tarefas/ e só as specs que ele cita.
3. Olhe o código existente que será tocado. Apresente um plano curto e siga.
4. Marque a tarefa como em andamento e implemente somente o que ela pede.
5. Escreva ou atualize os testes. Rode npm run tipos e npm run teste até passarem.
6. Confira cada critério de "Pronto quando" na prática e marque as caixas.
   Se um critério não puder ser verificado por você, diga qual e por quê.
7. Atualize PROGRESSO.md e, se preciso, decisoes.md. Faça um commit: "tarefa NN: resumo".
8. Pare. Responda com: o que ficou pronto, o que o Vitor deve testar agora
   e qual é a próxima tarefa.
```

**Pronto quando:** todos os arquivos existem, nenhuma informação da spec se perdeu, há um commit.
**Vitor testa:** abre `specs/PROGRESSO.md` e vê as 12 tarefas. Se `/tarefa` não aparecer, reabra o Claude Code.

### Tarefa 01: Esqueleto que já vira .exe
**Objetivo:** provar cedo que Electron, Nest e React conversam e que o instalador funciona no Windows.
**Fazer:** `package.json` com os comandos da seção 4; Nest no `utilityProcess` com `GET /api/saude`; token; painel com o texto "Jarvis no ar" vindo da API; instância única; `electron-builder` com instalador NSIS em português, por usuário.
**Pronto quando:** `npm run dev` abre a janela; chamada sem token recebe 401; `npm run exe` gera o instalador; fechar o app encerra todos os processos.
**Vitor testa:** instala o `.exe` e abre. O aviso azul do SmartScreen é esperado, porque o app não tem assinatura digital (que é paga): *Mais informações, Executar assim mesmo*.

### Tarefa 02: Tarefas e banco
**Objetivo:** guardar tarefas com todas as regras de 5.1.
**Fazer:** `shared/` (tipos e datas), banco com migrações, serviço e rotas de tarefas, `config`.
**Pronto quando:** testes cobrem cada regra de 5.1, com relógio controlável; os dados continuam lá depois de reiniciar.
**Vitor testa:** cria uma tarefa por uma chamada de exemplo que você vai fornecer.

### Tarefa 03: Painel com calendário
**Objetivo:** usar o app como agenda, ainda sem voz.
**Fazer:** aba Agenda da seção 6, criar, editar, concluir, excluir com *Desfazer*; atualização em tempo real pelo evento `tarefas`.
**Pronto quando:** funciona pelo teclado; mês com muitas tarefas e títulos longos não quebra; você conferiu por captura de tela em 1080×720 e 800×600.
**Vitor testa:** cadastra a semana dele de verdade.

### Tarefa 04: Lembretes
**Objetivo:** avisar na hora certa.
**Fazer:** verificação a cada 5 s; notificação do Windows (com `setAppUserModelId`); soneca de 10 minutos; lembretes perdidos com o PC desligado avisados juntos ao abrir.
**Pronto quando:** cada lembrete toca uma vez só; testes cobrem antecedência, soneca, perdido e remarcado.
**Vitor testa:** cria um lembrete para daqui a 2 minutos e fecha o painel.

### Tarefa 05: Entender português sem IA
**Objetivo:** o plano B da seção 5.6.
**Fazer:** `extrairTempo`, `interpretar`, resumos falados; aba Conversa e campo de texto ligados a `/api/conversa`.
**Pronto quando:** todas as frases da tabela 5.6 passam em teste.
**Vitor testa:** digita "me lembra de beber água às 16h" e "o que tenho hoje?".

### Tarefa 06: Ligar a IA
**Objetivo:** entender pedidos livres, de graça.
**Fazer:** cliente da OpenRouter conforme 5.5, chave com `safeStorage`, trava de modelo grátis, contador diário, plano B, ajustes de IA.
**Pronto quando:** testes com servidor simulado cobrem sucesso, JSON sujo, ação que falha, 400, 401, 429 por minuto e por dia, e tempo esgotado; cada comando gasta um pedido (dois só na primeira vez em que o formato estruturado for recusado).
**Vitor testa:** cria a chave em openrouter.ai/keys, sem cadastrar cartão, cola em Ajustes, clica em Testar e pede "reorganiza meu dia, estou cansado".

### Tarefa 07: Jarvis fala
**Objetivo:** ouvir a primeira resposta em voz alta.
**Fazer:** `baixar-modelos.mjs`; motor de TTS; texto para voz; fila de falas; envio por WebSocket; saudação ao abrir; `speechSynthesis` como reserva.
**Pronto quando:** lembretes e respostas são falados; `parar` corta na hora; testes de "texto para a voz" passam; a tela não trava durante a síntese.
**Vitor testa:** digita um pedido e ouve a resposta.

### Tarefa 08: Jarvis ouve
**Objetivo:** transformar voz em texto confiável.
**Fazer:** captura com `AudioWorklet` a 16 kHz (cancelamento de eco e redução de ruído ligados), VAD, reconhecedor, palavra de ativação.
**Pronto quando:** a tabela de ativação de 5.4 passa em teste; um teste gera frases com a voz do Jarvis, transcreve e reconhece o nome; microfone negado ou ausente mostra orientação.
**Vitor testa:** fala 10 vezes "Jarvis, que horas são?" e anota quantas funcionaram. Guarde as transcrições erradas para ampliar a tabela.

### Tarefa 09: Conversa completa
**Objetivo:** a cena da seção 2, do começo ao fim.
**Fazer:** máquina de estados de 5.4 unindo escuta, assistente e fala; lembretes esperam a conversa terminar.
**Pronto quando:** testes cobrem todas as transições; ele não responde à própria voz; um teste de ponta a ponta com áudio simulado (`--use-fake-device-for-media-stream`, `--use-file-for-fake-audio-capture`) cria uma tarefa.
**Vitor testa:** "Jarvis, me lembra de ligar pro dentista amanhã às três da tarde" e depois "Jarvis, o que eu tenho amanhã?".

### Tarefa 10: Viver em segundo plano
**Objetivo:** virar uma presença discreta na tela.
**Fazer:** widget da seção 6, bandeja (abrir painel, falar, silenciar, sair), atalho global, `backgroundThrottling: false`, `autoplay-policy=no-user-gesture-required`, iniciar com o Windows.
**Pronto quando:** funciona com o painel fechado; não rouba o foco do teclado; lembra a posição; atalho ocupado por outro programa gera aviso; silenciar desliga mesmo o microfone.
**Vitor testa:** trabalha uma hora com ele aberto e olha o consumo no Gerenciador de Tarefas.

### Tarefa 11: Ajustes e primeira abertura
**Objetivo:** alguém novo consegue usar sem ajuda.
**Fazer:** aba Ajustes completa; boas-vindas em 3 passos (microfone, chave opcional, teste de voz); aviso de privacidade da IA.
**Pronto quando:** todo ajuste vale na hora e sobrevive ao reinício; dá para pular a chave e usar o modo local.
**Vitor testa:** apaga os dados do app e refaz a primeira abertura.

### Tarefa 12: Instalador final
**Objetivo:** o `.exe` pronto para instalar em qualquer Windows 10 ou 11 de 64 bits.
**Fazer:** ícone próprio; modelos em `extraResources`; versões instalador e portátil; `README.md`; `LICENCAS.md` com as bibliotecas e os modelos de voz, conferidas na origem.
**Pronto quando:** instala e funciona num usuário sem Node e, fora a IA, sem internet; desinstalar pergunta sobre os dados; nenhuma chave nem token foi parar no pacote.
**Vitor testa:** `npm run exe`, instala pelo arquivo em `executavel/` e reinicia o PC com "iniciar com o Windows" ligado.

---

## 8. Riscos

| Risco | Resposta |
|---|---|
| Sotaque ou microfone ruim atrapalham o "Jarvis" | Clique e atalho funcionam sempre; a tabela de ativação cresce com os erros reais |
| 50 pedidos por dia acabam | Plano B local, contador visível |
| Modelo grátis lento ou confuso | Limite de 25 s, validação, plano B; dá para fixar um modelo `:free` em Ajustes |
| Antivírus ou SmartScreen reclamam | Esperado sem assinatura; README explica |
| Pasta do usuário com acento impede a voz de carregar | Testar na Tarefa 12; se falhar, copiar os modelos para `%ProgramData%` |
| Uso comercial no futuro | "Jarvis" é associado à Marvel: troque o nome antes de vender. O conversor de fonemas (espeak-ng) é GPL: reveja a licença antes de distribuir |
