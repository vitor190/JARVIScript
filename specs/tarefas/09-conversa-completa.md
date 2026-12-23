# Tarefa 09: Conversa completa

## Texto da tarefa
**Objetivo:** a cena da seção 2, do começo ao fim.
**Fazer:** máquina de estados de 5.4 unindo escuta, assistente e fala; lembretes esperam a conversa terminar.
**Pronto quando:** testes cobrem todas as transições; ele não responde à própria voz; um teste de ponta a ponta com áudio simulado (`--use-fake-device-for-media-stream`, `--use-file-for-fake-audio-capture`) cria uma tarefa.
**Vitor testa:** "Jarvis, me lembra de ligar pro dentista amanhã às três da tarde" e depois "Jarvis, o que eu tenho amanhã?".

## Specs que ela usa
- `specs/02-contratos.md`: 5.4 (estados da conversa), 5.3 (todos os eventos), 5.5 e 5.6 (assistente).
- `specs/00-visao.md`: seção 2 (a cena) e as regras do produto.

### Trechos essenciais
> **Vitor:** "Jarvis, qual a tarefa que eu tenho que fazer hoje?"
> **Jarvis:** "Para hoje, senhor, há duas tarefas: às 15 e 30, entregar relatório; e estudar NoSQL."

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

Evento `estado`: `carregando`, `dormindo`, `ouvindo`, `pensando`, `falando` ou `mudo`, com `detalhe`. Da janela: `ativar`, `parar`, `mudo {valor}`, `fimFala {fala}`, `erroMic {texto}`.

## Arquivos previstos
- `backend/src/conversa/maquina.ts` (máquina pura, com relógio/temporizadores injetáveis)
- `backend/src/conversa/orquestrador.ts` (liga VAD/STT, assistente, fila de falas, lembretes)
- `backend/test/maquina.test.ts`
- `test/e2e/conversa.e2e.ts` + WAV gerado com a voz do Jarvis

## Passos
1. Máquina de estados pura com todas as transições e temporizadores (8 s, 250 ms, áudio + 2,5 s).
2. Testes de cada transição e regra acima.
3. Orquestrador: conectar entrada de áudio, ativação, assistente, fala e eventos.
4. Lembretes entram numa fila e só são falados quando a conversa volta a *dormindo*.
5. `mudo`: estado próprio, microfone ignorado.
6. Teste de ponta a ponta: gerar WAV "Jarvis, me lembra de ligar pro dentista amanhã às três da tarde" com a voz do Jarvis, abrir o Electron com `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>` e conferir que a tarefa foi criada.

## Pronto quando
- [ ] testes cobrem todas as transições do diagrama
- [ ] "Jarvis, pedido" numa frase vai direto a *pensando*; só "Jarvis" → "Sim, senhor?" e *ouvindo*
- [ ] resposta terminada em `?` volta a *ouvindo* sem exigir o nome
- [ ] 8 s em silêncio em *ouvindo* volta a *dormindo*
- [ ] microfone ignorado em *pensando*/*falando* e por 250 ms depois; ele não responde à própria voz
- [ ] clique/atalho durante a fala interrompe e passa a *ouvindo*
- [ ] "deixa pra lá", "esquece", "cancela" encerram sem chamar a IA
- [ ] sem `fimFala`, segue após duração + 2,5 s
- [ ] lembretes esperam a conversa terminar
- [ ] teste de ponta a ponta com áudio simulado cria uma tarefa
- [ ] `npm run tipos` e `npm run teste` passam
