# Contratos

> Cópia literal da seção 5 do JARVIS-SPEC.md. Em caso de conflito, vale o JARVIS-SPEC.md.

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
