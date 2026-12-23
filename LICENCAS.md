# Licenças

O Jarvis Script é um projeto pessoal, de uso grátis e não comercial. Ele leva junto as bibliotecas e os modelos
abaixo, cada um com a sua licença. Conferidas na origem em 2026-12-23 (página de origem na última coluna).

## Modelos de voz (vão no instalador, em `resources/modelos`)

| Modelo | Uso no Jarvis | Licença | Origem conferida |
|---|---|---|---|
| NVIDIA NeMo `stt_pt_fastconformer_hybrid_large_pc` (convertido para sherpa-onnx, int8) | Fala para texto | **CC BY-NC 4.0: só uso não comercial**, com atribuição à NVIDIA | https://huggingface.co/nvidia/stt_pt_fastconformer_hybrid_large_pc |
| Piper `pt_BR-faber-medium` | Texto para fala (a voz do Jarvis) | Dados de treino CC0 (MODEL_CARD); repositório de vozes MIT. Ajustada a partir da voz inglesa `hifi_tts_92`, cuja licença o cartão não informa | https://huggingface.co/rhasspy/piper-voices/blob/main/pt/pt_BR/faber/medium/MODEL_CARD e https://huggingface.co/rhasspy/piper-voices |
| Silero VAD | Saber quando alguém está falando | MIT, © 2020-present Silero Team | https://github.com/snakers4/silero-vad/blob/master/LICENSE |
| `espeak-ng-data` (dados do espeak-ng, dentro do pacote da voz) | Conversor de fonemas da voz Piper | **GPL-3.0-or-later** | https://github.com/espeak-ng/espeak-ng/blob/master/COPYING |

Os pacotes vêm das versões preparadas pelo sherpa-onnx:
https://github.com/k2-fsa/sherpa-onnx/releases (tags `asr-models` e `tts-models`), conferidos por SHA-256 em
`scripts/baixar-modelos.mjs`.

Atribuição: reconhecimento de fala por *NVIDIA NeMo FastConformer (pt)*, licenciado sob CC BY-NC 4.0
(https://creativecommons.org/licenses/by-nc/4.0/); o modelo foi convertido para ONNX e quantizado em int8 pelo
projeto sherpa-onnx.

## Bibliotecas que vão no programa

| Biblioteca | Versão | Licença | Origem conferida |
|---|---|---|---|
| sherpa-onnx (`sherpa-onnx-node`, `sherpa-onnx-win-x64`) | 1.13.8 | Apache-2.0 | https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE |
| espeak-ng (compilado dentro do sherpa-onnx, usado pela voz Piper) | — | GPL-3.0-or-later | https://github.com/espeak-ng/espeak-ng (README e COPYING) |
| ONNX Runtime (`onnxruntime.dll`, dentro do sherpa-onnx) | — | MIT, © Microsoft Corporation | https://github.com/microsoft/onnxruntime/blob/main/LICENSE |
| Piper (formato da voz) | — | MIT, © 2022 Michael Hansen | https://github.com/rhasspy/piper/blob/master/LICENSE.md |
| Electron (inclui Chromium e Node.js) | 45.8.2 | MIT, © Electron contributors, © 2013-2020 GitHub Inc. As licenças do Chromium vão junto no instalador (`LICENSES.chromium.html`) | https://github.com/electron/electron/blob/main/LICENSE |
| NestJS (`@nestjs/common`, `core`, `platform-express`) | 12.7.6 | MIT | https://github.com/nestjs/nest |
| Express e dependências | 5.3.0 | MIT | https://github.com/expressjs/express |
| ws | 8.23.4 | MIT | https://github.com/websockets/ws |
| RxJS | 7.8.2 | Apache-2.0 | https://github.com/reactivex/rxjs |
| reflect-metadata | 0.2.2 | Apache-2.0 | https://github.com/rbuckton/reflect-metadata |
| tslib | 2.9.1 | 0BSD | https://github.com/Microsoft/tslib |
| React e React DOM (embutidos na tela) | 19.3.1 | MIT | https://github.com/react/react |
| Instrument Sans (fonte, embutida na tela via `@fontsource-variable/instrument-sans`) | 5.3.1 | SIL Open Font License 1.1 | https://github.com/Instrument/instrument-sans |

Dependências indiretas do backend (lidas do `package.json` de cada pacote instalado, com `npm ls --omit=dev`):
84 pacotes MIT, 5 ISC (`inherits`, `iterare`, `once`, `setprototypeof`, `wrappy`), 2 BSD-3-Clause (`ieee754`,
`qs`), além das já listadas. Nenhuma tem licença paga ou restritiva.

Ferramentas só de desenvolvimento (não vão no programa): TypeScript (Apache-2.0), Vite (MIT),
electron-builder (MIT), `tar` (BlueOak-1.0.0), `unbzip2-stream` (MIT).

## O que isso quer dizer na prática

- **Uso pessoal: tudo liberado e grátis.**
- **Venda ou uso comercial: não, do jeito que está.** O modelo de reconhecimento da NVIDIA é CC BY-NC 4.0
  (não comercial); seria preciso trocá-lo por um de licença livre. O nome "Jarvis" é associado à Marvel: troque o
  nome antes de vender.
- **Distribuir o instalador para outras pessoas:** o espeak-ng é GPL-3.0-or-later. Quem recebe o programa tem
  direito ao código-fonte do espeak-ng (público em https://github.com/espeak-ng/espeak-ng e, como parte do
  sherpa-onnx, em https://github.com/k2-fsa/sherpa-onnx). Reveja essa licença antes de distribuir.
- O ícone do Jarvis Script foi desenhado para este projeto (`scripts/gerar-icones.mjs`), sem marcas de terceiros.
