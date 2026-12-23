# Tarefa 07: Jarvis fala

## Texto da tarefa
**Objetivo:** ouvir a primeira resposta em voz alta.
**Fazer:** `baixar-modelos.mjs`; motor de TTS; texto para voz; fila de falas; envio por WebSocket; saudação ao abrir; `speechSynthesis` como reserva.
**Pronto quando:** lembretes e respostas são falados; `parar` corta na hora; testes de "texto para a voz" passam; a tela não trava durante a síntese.
**Vitor testa:** digita um pedido e ouve a resposta.

## Specs que ela usa
- `specs/02-contratos.md`: 5.4 (modelos, extração, texto para a voz), 5.3 (`audio`, `falaSistema`, `pararAudio`, `parar`, `fimFala`).
- `specs/00-visao.md`: armadilhas [testado] de `sherpa-onnx-node` e `tar`.
- `specs/01-arquitetura.md`: comandos `dev` e `modelos`.

### Trechos essenciais
**Modelos** (base `https://github.com/k2-fsa/sherpa-onnx/releases/download`). Confira o SHA-256 depois de baixar.

| Uso | Caminho | SHA-256 |
|---|---|---|
| VAD | `/asr-models/silero_vad.onnx` | `9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6` |
| Ouvir | `/asr-models/sherpa-onnx-nemo-transducer-stt_pt_fastconformer_hybrid_large_pc-int8.tar.bz2` | `870714949ac14c5a81a14e9f87f3e5e1bc81b127e23daff40c935de690a91bd2` |
| Falar | `/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2` | `7add3f923ad6bc25ca8a192805fd1a64d1b3893e4611c4a9719545a825039a83` |

O `tar` do Windows nem sempre abre `.bz2`: extraia em Node, com `unbzip2-stream` para um `.tar` temporário e depois `tar.x({ file, cwd })`. O caminho interno muda de pacote para pacote, então **procure os arquivos pelo nome** depois de extrair, sem confiar em `strip`. A extração leva cerca de um minuto; mostre progresso.

- Baixar os três modelos aqui (o script é único), mesmo que o reconhecedor só seja usado na Tarefa 08.
- `npm run dev` baixa os modelos se faltarem; `npm run modelos` só baixa (cerca de 175 MB).
- `sherpa-onnx-node` **exatamente `1.13.8`**; `tar` versão **7**; carregar com `createRequire`.
- `OfflineTts.createAsync`, `generateAsync` com `enableExternalBuffer: false`.
- **Texto para a voz:** antes de sintetizar, remova marcação e emojis e escreva por extenso: `15:30` → "15 e 30", `9h` → "9 horas", `00:00` → "meia-noite", `25/12` → "25 de dezembro". Gere frase por frase, para a primeira tocar logo.
- Eventos: `audio` (`fala` id, `wav` em base64, `ultimo`); `falaSistema` (texto, quando a voz própria não carregou: a janela usa `speechSynthesis`); `pararAudio`. Da janela: `parar`, `fimFala {fala}`.
- Se a janela não avisar o fim da fala, siga sozinho após a duração do áudio + 2,5 s.
- Ajustes usados: voz ligada, velocidade, tratamento, saudação ao abrir (valores na config; tela completa na Tarefa 11).

## Arquivos previstos
- `scripts/baixar-modelos.mjs` (download com progresso, SHA-256, extração em Node, busca por nome)
- `backend/src/voz/caminhosModelos.ts`, `backend/src/voz/tts.service.ts`, `textoParaVoz.ts`, `filaFalas.ts`
- `frontend/src/audio/tocador.ts` (toca WAV em fila, avisa `fimFala`, reserva com `speechSynthesis`)
- `backend/test/textoParaVoz.test.ts`, `filaFalas.test.ts`

## Passos
1. Script de download idempotente, com progresso, verificação de SHA-256 e extração por nome; integrar ao `dev`.
2. Motor de TTS carregado de forma assíncrona; estado `carregando` enquanto carrega.
3. `textoParaVoz` (limpeza, horas, datas, emojis) e divisão em frases.
4. Fila de falas: gera frase a frase, envia `audio` pelo WebSocket; `parar` esvazia a fila e emite `pararAudio`.
5. Tocador na tela; `fimFala`; reserva `speechSynthesis` quando receber `falaSistema`.
6. Falar respostas do assistente e lembretes; saudação ao abrir (se ligada).
7. Conferir que a tela não trava (síntese fora da thread da tela, já que roda no backend).

## Pronto quando
- [x] `npm run modelos` baixa, confere SHA-256 e extrai, mostrando progresso; rodar de novo não baixa outra vez
- [x] testes de "texto para a voz" passam (15:30, 9h, 00:00, 25/12, marcação, emojis, divisão em frases)
- [x] respostas são faladas; a primeira frase começa antes das seguintes ficarem prontas
- [x] lembretes são falados
- [x] `parar` corta na hora
- [x] sem a voz própria, a janela fala com `speechSynthesis`
- [x] a tela não trava durante a síntese
- [x] sem conseguir ouvir o som: roteiro escrito para o Vitor conferir
- [x] `npm run tipos` e `npm run teste` passam

## Como foi conferido (2026-12-23)
- `npm run modelos`: baixou os 3 modelos (0,6 + 101,6 + 64,1 MB), SHA-256 conferido, extração com progresso em porcentagem, arquivos achados pelo nome em `modelos/vad`, `modelos/ouvir` e `modelos/falar`. Rodar de novo: "já está pronto" para os três, em 1 s.
- App construído aberto com pasta de dados separada, espiando a tela pelo DevTools:
  - Saudação ao abrir: duas frases em WAV; a primeira começou a tocar (2,9 s após abrir, com a voz carregando) antes de a segunda chegar.
  - Pedido "anota reunião com o time hoje às 15:30": o áudio chegou 0,34 s depois da resposta e tocou 3,5 s. A janela avisou `fimFala` e o estado voltou a "pronto". O aviso "Respondi sem IA" apareceu na tela e não foi falado.
  - Lembrete criado para o minuto seguinte: falado ("Lembrete, senhor: Beber água. Hoje às 5 e 16.") junto com a notificação.
  - "parar" no meio de uma fala de duas frases: o som parou no mesmo milissegundo do clique; a segunda frase nunca tocou; o backend mandou `pararAudio`.
  - Maior intervalo entre quadros da tela durante a síntese: 22 ms (não trava; a síntese roda no backend com `generateAsync`). No teste automático, o processo do backend seguiu respondendo durante a síntese.
  - Sem `modelos/falar` (pasta renomeada só para o teste): estado "pronto, com a voz do Windows", a saudação saiu por `speechSynthesis` com a voz "Microsoft Daniel - Portuguese (Brazil)", e "parar" cancelou a fala do Windows na hora.
- Não deu para ouvir o som daqui: o que foi conferido é o áudio gerado (WAV válido, duração, amostras com som) e o caminho até tocar. O roteiro abaixo é para o Vitor.

## Roteiro de escuta para o Vitor
1. Rode `npm run dev` (na primeira vez ele baixa cerca de 175 MB de modelos; depois, não baixa de novo).
2. Ao abrir, em uns 3 segundos, você deve ouvir uma voz masculina brasileira: "Bom dia/Boa tarde/Boa noite, senhor. Estou à disposição." O topo mostra "● falando…" e o botão "parar".
3. Digite "anota dentista amanhã às 15:30" e tecle Enter. Ele deve dizer "Anotado, senhor: dentista, amanhã às 15 e 30." (fala "15 e 30", não "15 dois pontos 30").
4. Digite "o que tenho para a semana?" e, enquanto ele fala, clique em "parar": a voz precisa calar na hora.
5. Digite "me lembra de beber água às HH:MM" com o minuto seguinte. Quando der a hora, além da notificação, ele fala "Lembrete, senhor: Beber água. Hoje às …".
6. Confira se a voz não está picotada, cortada no começo ou muito rápida/lenta, e se a tela continua respondendo enquanto ele fala (role o calendário, troque de aba).
7. (Opcional) Para ouvir a reserva: feche o app pelo "Sair", renomeie `modelos/falar` para `modelos/falar-x`, abra de novo: o topo mostra "pronto, com a voz do Windows" e a saudação sai com a voz do Windows. Depois volte o nome para `modelos/falar`.
