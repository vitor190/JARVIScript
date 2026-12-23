# Tarefa 08: Jarvis ouve

## Texto da tarefa
**Objetivo:** transformar voz em texto confiável.
**Fazer:** captura com `AudioWorklet` a 16 kHz (cancelamento de eco e redução de ruído ligados), VAD, reconhecedor, palavra de ativação.
**Pronto quando:** a tabela de ativação de 5.4 passa em teste; um teste gera frases com a voz do Jarvis, transcreve e reconhece o nome; microfone negado ou ausente mostra orientação.
**Vitor testa:** fala 10 vezes "Jarvis, que horas são?" e anota quantas funcionaram. Guarde as transcrições erradas para ampliar a tabela.

## Specs que ela usa
- `specs/02-contratos.md`: 5.4 (configuração do reconhecedor, VAD, palavra de ativação), 5.3 (quadros binários, `erroMic`, `transcricao`).
- `specs/00-visao.md`: regra "Áudio não sai do computador"; alternativas descartadas.
- `specs/01-arquitetura.md`: permissão de microfone só para a origem do app.
- `specs/03-interface.md`: mensagens de erro com problema e solução.

### Trechos essenciais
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
- `OfflineRecognizer.createAsync`, `decodeAsync`, `vad.front(false)`.
- Áudio da janela: quadros binários PCM 16 bits, mono, 16 kHz.

**Palavra de ativação.** Compare sem acentos e sem maiúsculas, só nas 4 primeiras palavras ou na última:

| Deve acordar (saídas reais do modelo) | Não pode acordar |
|---|---|
| Jarvis, Jarviso, Jarvisto, Jarvisz, Jervis, Jávis | Eu já vi esse filme ontem. |
| Já avis, … / Já avise quais são… / Já vis | Já avisei o João sobre a festa. |
| Só a palavra: Tervis, Gravis, Chaves, Ei Braves | As chaves estão em cima da mesa. |
| Que horas são, Jarvis? | Já é isso mesmo, pode fechar. / Já vi. |

- O que foi ouvido sem a palavra "Jarvis" é descartado sem ser gravado nem registrado em log.
- Erro de exemplo: "O Windows bloqueou o microfone. Abra Configurações, Privacidade, Microfone e permita aplicativos da área de trabalho."

## Arquivos previstos
- `frontend/src/audio/captura.ts`, `frontend/src/audio/worklet-16k.js` (reamostragem para 16 kHz, Int16)
- `electron/main.ts` (`setPermissionRequestHandler` só para a origem do app)
- `backend/src/voz/vad.service.ts`, `stt.service.ts`, `bpeVocab.ts`, `ativacao.ts`
- `backend/test/ativacao.test.ts`, `bpeVocab.test.ts`, `voz-ida-volta.test.ts` (TTS → STT)

## Passos
1. `ativacao.ts`: normalização (sem acento, minúsculas), janelas de 4 primeiras palavras e última; variantes da tabela; retorna também o resto da frase após o nome.
2. Teste da tabela inteira.
3. Gerar `bpeVocab` e `hotwordsFile`; carregar reconhecedor e VAD de forma assíncrona.
4. Captura no `AudioWorklet` com `echoCancellation`, `noiseSuppression`; envio por WebSocket.
5. VAD no backend; trechos de fala com 0,4 s de silêncio nas pontas; transcrição; evento `transcricao`.
6. Descarte sem log do que não tiver o nome (enquanto dormindo).
7. Teste de ida e volta: sintetiza "Jarvis, que horas são?" etc. com a voz do Jarvis, transcreve e confere a ativação.
8. Microfone negado/ausente: `erroMic` e orientação clara na tela.

## Pronto quando
- [x] a tabela de ativação de 5.4 passa em teste (todas as linhas dos dois lados)
- [x] teste gera frases com a voz do Jarvis, transcreve e reconhece o nome
- [x] microfone negado ou ausente mostra orientação (problema + solução)
- [x] fala sem o nome não é gravada nem aparece em log
- [x] permissão de microfone só para a origem do app
- [x] sem poder falar no microfone: roteiro escrito para o Vitor (10× "Jarvis, que horas são?")
- [x] `npm run tipos` e `npm run teste` passam

## Como foi verificado (2026-12-23)
- `backend/test/ativacao.test.ts`: todas as linhas da tabela, dos dois lados, e mais alguns casos.
- `backend/test/voz-ida-volta.test.ts`: a voz Piper fala "Jarvis, que horas são?", "Que horas são, Jarvis?", "Jarvis." etc.; o reconhecedor transcreve e a ativação acha o nome; frases da coluna "não pode acordar" não acordam. Depois, o mesmo pelo `/ws` em quadros PCM de 100 ms: chega `transcricao`; a frase sem o nome não chega na tela nem aparece no log; enquanto ele fala, o microfone é ignorado.
- App de verdade (`app://jarvis`, com a CSP) aberto com `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav da voz do Jarvis>`: o topo mostra `pronto · diga "Jarvis"` e a faixa "Ouvi: Jarvis que horas são?". Com o WAV "As chaves estão em cima da mesa." por 30 s: nada na tela, nada no log.
- `getUserMedia` trocado por um que falha (`NotAllowedError`, `NotFoundError`): a faixa mostra o problema e a solução, com "Tentar de novo".
- Permissões na tela: microfone `granted`, câmera `denied`, pedir vídeo dá `NotAllowedError`.
- Não verificado por mim: microfone de verdade e o bloqueio real da privacidade do Windows (não tenho como falar nem mexer nos ajustes do Windows). Roteiro abaixo.

## Roteiro para o Vitor (microfone de verdade)
1. `npm run dev` (ou o app instalado depois da Tarefa 12). Espere a saudação terminar. No topo deve aparecer `pronto · diga "Jarvis"`.
2. Fale normalmente, a um braço do computador: **"Jarvis, que horas são?"**. Faça uma pausa de 1 a 2 segundos entre uma vez e outra. Repita **10 vezes**.
3. A cada vez, a faixa **Ouvi** sob o topo deve mostrar o que ele entendeu (ex.: "Jarvis, que horas são?"). Anote quantas das 10 apareceram e copie as que vieram com erro (ex.: "Já avis que horas são"): elas ampliam a tabela de ativação.
4. Por enquanto ele só **mostra** o que ouviu; responder ao pedido falado chega na Tarefa 09.
5. Fale uma frase sem o nome ("as chaves estão em cima da mesa"): nada deve aparecer.
6. Microfone bloqueado: em Configurações do Windows › Privacidade › Microfone, desligue "Permitir que aplicativos da área de trabalho acessem o microfone" e abra o Jarvis de novo. Deve aparecer a faixa "O Windows bloqueou o microfone…" com "Tentar de novo". Ligue de novo e clique em "Tentar de novo".
7. Sem microfone (desconecte o fone/microfone, se for externo): a faixa diz "Nenhum microfone encontrado…" ou "O microfone foi desconectado…"; ao conectar de novo, ele volta a ouvir sozinho.

