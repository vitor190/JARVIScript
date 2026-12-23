# Tarefa 11: Ajustes e primeira abertura

## Texto da tarefa
**Objetivo:** alguém novo consegue usar sem ajuda.
**Fazer:** aba Ajustes completa; boas-vindas em 3 passos (microfone, chave opcional, teste de voz); aviso de privacidade da IA.
**Pronto quando:** todo ajuste vale na hora e sobrevive ao reinício; dá para pular a chave e usar o modo local.
**Vitor testa:** apaga os dados do app e refaz a primeira abertura.

## Specs que ela usa
- `specs/03-interface.md`: Ajustes, mensagens de erro, telas vazias.
- `specs/02-contratos.md`: 5.2 (`/api/config`, `testar-chave`, `DELETE /api/conversa`), 5.3 (`config`).
- `specs/00-visao.md`: limites da OpenRouter (aviso de privacidade), regra Nunca fica mudo.

### Trechos essenciais
**Ajustes:** chave da OpenRouter (com botão Testar e passo a passo), usar IA, modelo, pedidos usados hoje (de 50), modo de escuta (*sempre atento* ou *só pelo atalho*), microfone, voz ligada, velocidade, tratamento, saudação ao abrir, atalho, iniciar com o Windows, limpar conversa.

- Parte dos provedores grátis pode usar os textos para treinar modelos. O painel deve avisar isso em Ajustes e permitir desligar a IA.
- Modelo: só `openrouter/free` ou terminados em `:free`.
- Erros dizem o problema e a solução.

## Arquivos previstos
- `frontend/src/painel/Ajustes.tsx` (completo), `frontend/src/boasVindas/BoasVindas.tsx`
- `backend/src/config/…` (novos campos, evento `config`)
- `electron/main.ts` (aplicar atalho, microfone, início com o Windows ao mudar)
- `backend/test/config.test.ts`

## Passos
1. Completar o modelo de config com padrões e validação de cada campo.
2. Aba Ajustes com todos os itens; cada mudança aplica na hora (evento `config`).
3. Passo a passo da chave: openrouter.ai/keys, sem cartão; botão Testar.
4. Aviso de privacidade da IA e opção de desligar.
5. Boas-vindas na primeira abertura: 1) microfone (permissão e escolha), 2) chave opcional (pular → modo local), 3) teste de voz.
6. Marcar a primeira abertura como concluída na config.
7. Testes de persistência e validação.

## Pronto quando
- [x] todos os ajustes da lista existem
- [x] cada ajuste vale na hora, sem reiniciar
- [x] cada ajuste sobrevive ao reinício
- [x] dá para pular a chave e usar o modo local
- [x] aviso de privacidade da IA visível, com opção de desligar
- [x] boas-vindas em 3 passos só na primeira abertura; reaparece após apagar os dados
- [x] `npm run tipos` e `npm run teste` passam

## Verificação (2026-12-23)
Feita com o app construído (`npm run construir`), numa pasta de dados separada (apagada para cada primeira abertura), com CDP e teclas de verdade (keybd_event).
- **Primeira abertura:** com a pasta de dados vazia e aberto com `--oculto` (como o Windows abre), o painel abriu direto nas boas-vindas. Passo 1: microfone "ligado", lista com os microfones; escolher o 2º gravou o id e o anel reabriu com ele. Passo 2: "Pular: usar sem IA" gravou `usarIa: false`. Passo 3: "Ouvir o Jarvis" respondeu "Falando agora…". "Concluir" gravou `boasVindasConcluidas: true` e mostrou o painel normal.
- **Modo local depois de pular:** "me lembra de beber água amanhã às 16h" → "Anotado, senhor: beber água, amanhã às 16:00." com `fonte: local` e sem o aviso "Respondi sem IA".
- **Vale na hora:** modo de escuta "só pelo atalho" fechou o microfone do anel na hora (e "sempre atento" reabriu); voz desligada → "Ouvir a voz" explica que está desligada; velocidade 1,50× gravada 400 ms depois de soltar; tratamento "chefe"; saudação desligada; atalho trocado para Ctrl+Alt+K pelo campo de gravação e, apertado de verdade, levou a *ouvindo*. O Ctrl+Shift+J antigo ficou livre (outro processo conseguiu registrá-lo); voltar para ele com o outro processo segurando mostrou em Ajustes "O atalho Ctrl+Shift+J já é usado por outro programa…". "Limpar conversa" apagou 2 mensagens.
- **Sobrevive ao reinício:** fechando e abrindo, GET /api/config devolveu tudo igual (microfone, usarIa, velocidade 1.5, chefe, saudação desligada, atalho, boas-vindas concluídas); sem o outro processo, o Ctrl+Shift+J voltou a funcionar (tecla de verdade → *ouvindo*) e o aviso sumiu. Teste automático: `backend/test/config.test.ts` grava todos os ajustes num banco em arquivo, fecha, abre e compara.
- **Iniciar com o Windows:** com `JARVIS_INICIO_WINDOWS=1`, aberto com `--oculto` e boas-vindas feitas, só o anel abriu (sem painel) e a entrada "Jarvis Script" foi gravada em `HKCU\...\Run`; desligar apagou na hora, ligar gravou, desligar apagou de novo. O registro ficou igual ao de antes do teste.
- **Reaparece:** apagando a pasta de dados e abrindo de novo, as boas-vindas voltaram no passo 1.
- `npm run tipos`, `npm run teste` (270 testes) e `npm run e2e` passam.
- Não deu para verificar aqui: ouvir a frase do teste de voz (não há quem escute; a fila de falas recebeu a frase), o teste do microfone de verdade no passo 1 (a captura usou um microfone falso em silêncio), "Salvar e testar" com uma chave real da OpenRouter nas boas-vindas (não há chave aqui; o formulário é o mesmo da Tarefa 06), e a entrada do Windows com o app instalado.

## Roteiro para o Vitor
1. Feche o Jarvis (bandeja → "Sair do Jarvis") e apague os dados do app: a pasta `%APPDATA%\Jarvis Script` (a mesma no `npm run dev` e no app instalado). Isso apaga tarefas, conversa e a chave guardada.
2. `npm run dev`. O painel abre nas boas-vindas, passo 1 de 3.
3. Passo 1: confira que diz "Microfone ligado"; escolha seu microfone na lista; diga "Jarvis, que horas são?". Deve aparecer "Ouvi: …" e ele responde. Próximo.
4. Passo 2: clique em "Pular: usar sem IA". (Outra vez, teste com a chave: cole, "Salvar e testar", e ele avança sozinho com a IA ligada.)
5. Passo 3: "Ouvir o Jarvis": ele fala "Olá, senhor. Esta é a minha voz…". Concluir.
6. Digite "me lembra de beber água às 16h": ele responde sem IA e sem aviso.
7. Em Ajustes, mude a velocidade e clique em "Ouvir a voz"; troque o tratamento para "chefe" e diga "Jarvis": ele responde "Sim, chefe?". Troque o atalho (clique no campo e aperte, por exemplo, Ctrl+Alt+K) e use-o com outro programa na frente.
8. Feche o Jarvis pela bandeja, abra de novo e confira que tudo ficou como você deixou e que as boas-vindas não voltaram.
