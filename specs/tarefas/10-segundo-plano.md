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
- [ ] tudo funciona com o painel fechado
- [ ] widget não rouba o foco do teclado
- [ ] lembra a posição e volta para a tela se o monitor sumir
- [ ] atalho ocupado por outro programa gera aviso
- [ ] silenciar desliga mesmo o microfone (indicador de microfone do Windows apaga)
- [ ] bandeja com abrir painel, falar, silenciar, sair
- [ ] cada estado do widget tem aparência distinta e texto para leitor de tela
- [ ] iniciar com o Windows liga e desliga
- [ ] `npm run tipos` e `npm run teste` passam
