# Tarefa 10: Viver em segundo plano

## Texto da tarefa
**Objetivo:** virar uma presença discreta na tela.
**Fazer:** widget da seção 6, bandeja (abrir painel, falar, silenciar, sair), atalho global, `backgroundThrottling: false`, `autoplay-policy=no-user-gesture-required`, iniciar com o Windows.
**Pronto quando:** funciona com o painel fechado; não rouba o foco do teclado; lembra a posição; atalho ocupado por outro programa gera aviso; silenciar desliga mesmo o microfone.
**Vitor testa:** trabalha uma hora com ele aberto e olha o consumo no Gerenciador de Tarefas.

## Specs que ela usa
- `specs/03-interface.md`: widget, anel de voz, cores, acessibilidade.
- `specs/00-visao.md`: "O que ele faz" (widget, bandeja, `Ctrl+Shift+J`).
- `specs/02-contratos.md`: 5.3 (`estado`, `ativar`, `mudo`), 5.4 (clique/atalho).
- `specs/01-arquitetura.md`: segurança das janelas.

### Trechos essenciais
- Acorda ao ouvir "Jarvis", ao clicar no widget ou com o atalho `Ctrl+Shift+J`.
- **Elemento marcante:** o anel de voz em latão (`#F2B65A`), que reage ao volume real do microfone e da fala. Todo o resto fica quieto.
- **Widget** (sem moldura, transparente, sempre no topo, fora da barra de tarefas)
  - Em repouso: só o anel, cerca de 96 px. Em conversa: abre um balão com o que foi entendido e a resposta.
  - Clique: falar. Clique duplo: abrir o painel. Botão direito: menu. Arrastável; lembra a posição e volta para a tela se o monitor sumir.
  - Cada estado tem aparência distinta **e** texto para leitor de tela.
- Respeite `prefers-reduced-motion`. Não imite a interface dos filmes: nada de HUD azul, reator, círculos de ficção científica ou logotipos.
- Fechar o painel não encerra o app; ele continua na bandeja.
- Janelas com `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.

## Arquivos previstos
- `electron/widget.ts`, `electron/bandeja.ts`, `electron/atalho.ts`, `electron/inicioWindows.ts`
- `frontend/src/widget/Widget.tsx`, `Anel.tsx`, `Balao.tsx`
- `icones/bandeja.png` (provisório até a Tarefa 12)

## Passos
1. Janela widget: `frame: false`, `transparent: true`, `alwaysOnTop`, `skipTaskbar`, `focusable: false` (ou `showInactive`), `backgroundThrottling: false`.
2. Mover a captura de áudio e o tocador para o widget (funciona sem o painel).
3. Anel reagindo ao volume do microfone e da fala; estados distintos + `aria-live`.
4. Clique / clique duplo / menu de contexto; arrastar e salvar posição; reposicionar se o monitor sumir.
5. Bandeja: abrir painel, falar, silenciar, sair.
6. `globalShortcut` com `Ctrl+Shift+J`; se falhar o registro, mostrar aviso.
7. `app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')`.
8. Iniciar com o Windows (`app.setLoginItemSettings`), ligado aos ajustes.
9. Silenciar: para a captura do microfone de fato (encerra as faixas), não só ignora.

## Pronto quando
- [x] tudo funciona com o painel fechado
- [x] widget não rouba o foco do teclado
- [x] lembra a posição e volta para a tela se o monitor sumir
- [x] atalho ocupado por outro programa gera aviso
- [x] silenciar desliga mesmo o microfone (indicador de microfone do Windows apaga)
- [x] bandeja com abrir painel, falar, silenciar, sair
- [x] cada estado do widget tem aparência distinta e texto para leitor de tela
- [x] iniciar com o Windows liga e desliga
- [x] `npm run tipos` e `npm run teste` passam

## Verificação (2026-12-23)
Feita com o app construído (`npm run construir`), numa pasta de dados separada, com mouse e teclado de verdade (SendInput) e CDP.
- **Painel fechado:** `npm run e2e` agora abre com `--oculto` (só o widget, sem painel nenhum): o WAV "Járvis, me lembra de ligar pro dentista amanhã às três da tarde" virou a tarefa e a resposta falada. Fechar o painel no X só o esconde; o anel segue ouvindo e falando.
- **Foco:** com o campo de pedido do painel focado (e depois com o VS Code na frente), um clique no anel passou o Jarvis a *ouvindo* e a janela da frente e o foco do teclado continuaram onde estavam.
- **Posição:** arrastar o anel com o mouse move a janela, não conta como clique e grava `widget.json`; fechando e abrindo, ele volta ao mesmo lugar. Com a posição salva num monitor que não existe (x = 3100), ele abriu no canto inferior direito. Os casos de monitor (sumiu, meio fora, entre dois monitores) estão em `backend/test/widget.test.ts`.
- **Atalho ocupado:** com outro processo segurando Ctrl+Shift+J, o Jarvis registrou o aviso, mandou a notificação "Atalho do Jarvis indisponível" e o menu mostra "Atalho Ctrl+Shift+J ocupado ou inválido". Sem o outro processo, Ctrl+Shift+J (tecla de verdade) leva a *ouvindo*. Trocar o atalho nos ajustes vale na hora ("Ctrl+Alt+K" funcionou; "Banana" gera aviso de inválido).
- **Silenciar:** com o microfone de verdade, o registro do Windows que acende o ícone do microfone (CapabilityAccessManager, `LastUsedTimeStop`) passou de "em uso" para "livre" ao marcar "Silenciar o microfone" na bandeja, e voltou a "em uso" ao desmarcar. No modo "só pelo atalho", fica livre dormindo, em uso só enquanto ouve, e livre de novo 8 s depois.
- **Bandeja e menu do widget:** abrir painel, falar (com o atalho no nome), silenciar (marcado quando mudo; "Falar" desativado), sair. Clique duplo no anel abre o painel sem acordar o Jarvis.
- **Sair:** o backend fecha o banco antes de sair: `jarvis.db-wal` e `-shm` somem (antes ficavam).
- **Estados:** `descreverWidget` (testado) dá aparência e texto diferentes para cada estado; conferido na tela dormindo, ouvindo, falando (halo) e mudo (anel cinza riscado). Pedido escrito abre o balão à esquerda do anel, sem tirar o anel do lugar.
- **Iniciar com o Windows:** com `JARVIS_INICIO_WINDOWS=1` (só para o teste no dev), ligar gravou "Jarvis Script" em `HKCU\...\Run` com `--oculto`; desligar apagou. O registro ficou igual ao de antes do teste.
- **Consumo parado** (painel aberto, sempre atento): cerca de 3% de um núcleo; o backend com os modelos de voz ocupa ~380 MB.
- Não deu para verificar aqui: reiniciar o Windows de verdade (e com o app instalado, que é quando a entrada vale), tirar um monitor com o app aberto (o código reage a `display-removed`, mas só há um monitor), a notificação aparecer como balão (ela foi para a Central de Ações; rodando sem instalar, o Windows mostra "Electron"), o leitor de tela (Narrador) lendo os estados, e a uma hora de uso.

## Roteiro para o Vitor
1. `npm run dev`. Aparecem o painel, o anel no canto inferior direito e o ícone redondo na bandeja (perto do relógio; pode estar escondido na setinha ^).
2. Feche o painel no X. Diga "Jarvis, o que eu tenho hoje?": o anel fica mais grosso ouvindo, gira pensando, ganha um halo falando, e o balão mostra o que ele ouviu e a resposta.
3. Clique no Bloco de Notas, digite algo e, sem clicar nele de novo, clique no anel: ele passa a ouvir e o que você digitar continua indo para o Bloco de Notas.
4. Arraste o anel para outro canto. Saia (botão direito → "Sair do Jarvis") e abra de novo: ele volta para o mesmo lugar.
5. Aperte **Ctrl+Shift+J** com outro programa na frente: ele passa a ouvir.
6. Botão direito no ícone da bandeja → "Silenciar o microfone": o ícone de microfone do Windows (na bandeja) some e o anel fica cinza e riscado. Desmarque: o ícone volta.
7. Clique duas vezes no anel: o painel abre.
8. Teste da tarefa: deixe-o aberto por uma hora trabalhando normalmente e olhe o Gerenciador de Tarefas (o "Jarvis Script"/Electron e o "Jarvis Backend").
9. "Iniciar com o Windows" só vale com o app instalado (`npm run exe`): instale, reinicie o computador e confira que só o anel e o ícone aparecem, sem o painel. O `npm run dev` nunca mexe nisso. Para desligar, por enquanto: Configurações do Windows › Aplicativos › Inicialização (a chave "iniciar com o Windows" nos Ajustes chega na Tarefa 11).
