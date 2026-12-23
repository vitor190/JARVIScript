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
- [ ] `npm run modelos` baixa, confere SHA-256 e extrai, mostrando progresso; rodar de novo não baixa outra vez
- [ ] testes de "texto para a voz" passam (15:30, 9h, 00:00, 25/12, marcação, emojis, divisão em frases)
- [ ] respostas são faladas; a primeira frase começa antes das seguintes ficarem prontas
- [ ] lembretes são falados
- [ ] `parar` corta na hora
- [ ] sem a voz própria, a janela fala com `speechSynthesis`
- [ ] a tela não trava durante a síntese
- [ ] sem conseguir ouvir o som: roteiro escrito para o Vitor conferir
- [ ] `npm run tipos` e `npm run teste` passam
