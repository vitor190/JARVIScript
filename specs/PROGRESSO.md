# Progresso

Situação: a fazer, em andamento ou pronta. Data no formato AAAA-MM-DD.

| Tarefa | Situação | Data | Observação |
|---|---|---|---|
| 00 Preparar o terreno | pronta | 2026-12-23 | Specs, CLAUDE.md e skill /tarefa criados |
| 01 Esqueleto que já vira .exe | pronta | 2026-12-23 | Electron 45 + Nest 12 + React 19; token, instância única, instalador NSIS. Falta o Vitor instalar o .exe |
| 02 Tarefas e banco | pronta | 2026-12-23 | SQLite com migrações, regras de 5.1, rotas de tarefas e config, relógio injetável, evento interno. Botão provisório (removido na 03) |
| 03 Painel com calendário | pronta | 2026-12-23 | Painel com abas, calendário do mês, coluna do dia, Atrasadas · Sem data, formulário, Desfazer; WebSocket `/ws` com token avisa `tarefas` e `config`. Falta o Vitor cadastrar a semana dele |
| 04 Lembretes | pronta | 2026-12-23 | Verificação a cada 5 s, notificação com "Adiar 10 min" e clique que abre o painel, perdidos juntos ao abrir, fechar o painel só esconde (botão Sair). Falta o Vitor ver o nome "Jarvis Script" na notificação com o app instalado |
| 05 Entender português sem IA | pronta | 2026-12-23 | Interpretador local (`shared/interpretador/`) com todas as frases de 5.6; `/api/conversa` (GET, POST, DELETE) grava `mensagens` e emite `resposta` com `fonte: local`; campo de pedido no topo e aba Conversa com Limpar. Falta o Vitor digitar os pedidos do roteiro |
| 06 Ligar a IA | pronta | 2026-12-23 | Cliente OpenRouter (um pedido por comando, 25 s, json_schema com recuo lembrado, JSON sujo), trava de modelo grátis, cotas 50/dia e 429 por minuto/dia, plano B com aviso; chave com safeStorage; Ajustes de IA. Falta o Vitor criar a chave e pedir "reorganiza meu dia, estou cansado" |
| 07 Jarvis fala | pronta | 2026-12-23 | `npm run modelos` baixa os 3 modelos com SHA-256 e extração em Node; voz Piper no backend (frase a frase, WAV pelo /ws), fila com `fimFala`/tempo limite, "parar" corta na hora, reserva `speechSynthesis`; fala respostas, lembretes e saudação ao abrir. Falta o Vitor ouvir (roteiro na tarefa) |
| 08 Jarvis ouve | pronta | 2026-12-23 | Captura no AudioWorklet (16 kHz, eco e ruído), VAD e reconhecedor offline no backend com bpeVocab/hotword, palavra de ativação com a tabela de 5.4, evento `transcricao` (faixa "Ouvi"), fala sem o nome descartada sem log, microfone só para a origem do app, orientação para microfone negado/ausente. Falta o Vitor falar 10× "Jarvis, que horas são?" (roteiro na tarefa) |
| 09 Conversa completa | pronta | 2026-12-23 | Máquina de estados pura (`conversa/maquina.ts`) + orquestrador: "Jarvis, pedido" vai direto a pensando, só "Jarvis" → "Sim, senhor?", resposta em `?` volta a ouvir, 8 s de silêncio, microfone fechado falando/pensando/mudo e 250 ms depois, clique interrompe, "deixa pra lá" encerra, lembretes esperam; botão "falar" ligado; `npm run e2e` cria tarefa por áudio simulado. Falta o Vitor conversar de verdade (roteiro na tarefa) |
| 10 Viver em segundo plano | pronta | 2026-12-23 | Widget (anel de latão sem moldura, transparente, sempre no topo, sem foco; balão; arrastar com posição guardada e volta à tela), que agora ouve e fala sozinho (painel só espelha), bandeja e menu (abrir painel, falar, silenciar, sair), Ctrl+Shift+J com aviso se ocupado, silenciar fecha as faixas do microfone, só pelo atalho abre o microfone ao ouvir, iniciar com o Windows (`--oculto`), sair fecha o banco. Falta o Vitor usar uma hora e olhar o consumo (roteiro na tarefa) |
| 11 Ajustes e primeira abertura | a fazer | | |
| 12 Instalador final | a fazer | | |
