# Tarefa 03: Painel com calendário

## Texto da tarefa
**Objetivo:** usar o app como agenda, ainda sem voz.
**Fazer:** aba Agenda da seção 6, criar, editar, concluir, excluir com *Desfazer*; atualização em tempo real pelo evento `tarefas`.
**Pronto quando:** funciona pelo teclado; mês com muitas tarefas e títulos longos não quebra; você conferiu por captura de tela em 1080×720 e 800×600.
**Vitor testa:** cadastra a semana dele de verdade.

## Specs que ela usa
- `specs/03-interface.md` (inteiro; aqui só a aba Agenda e a moldura do painel).
- `specs/02-contratos.md`: 5.2 (rotas de tarefas) e 5.3 (WebSocket, evento `tarefas`).
- `specs/01-arquitetura.md`: segurança (token no `/ws`).

### Trechos essenciais
- Cores: fundo `#14201F`, superfície `#1B2A28`, linhas `#2C3F3C`, texto `#E8EFE9`, secundário `#93A8A1`, latão `#F2B65A` (voz e ação), coral `#EF7B5A` só para atraso.
- Letra: Instrument Sans (`@fontsource-variable/instrument-sans`), embutida. Horários com algarismos tabulares.
- Sem rótulos em maiúsculas, sem gradiente decorativo, sem animação de entrada. Respeite `prefers-reduced-motion`. Foco de teclado visível e uso completo pelo teclado.
- Painel 1080 × 720, redimensionável:
```
┌ Jarvis   ○ dormindo      [ Escreva um pedido…            ] [falar] ┐
│ Agenda │ Conversa │ Ajustes                                        │
├──────────────────────────────────────────┬─────────────────────────┤
│  dezembro de 2026            ‹ hoje ›    │ quarta-feira, 23        │
│  seg  ter  qua  qui  sex  sáb  dom       │ 15:30  Entregar rel. ○  │
│   …títulos das tarefas em cada dia…      │ sem hora  NoSQL      ○  │
│                                          │ + Nova tarefa           │
│                                          │ Atrasadas · Sem data    │
└──────────────────────────────────────────┴─────────────────────────┘
```
- Telas vazias dizem o que fazer: "Nada marcado. Diga: Jarvis, me lembra de…".
- WebSocket `/ws?token=`; evento `tarefas` = recarregar dados.

## Arquivos previstos
- `backend/src/ws/…` (gateway `ws` com token, emite `tarefas`)
- `frontend/src/painel/Painel.tsx`, `Agenda/Calendario.tsx`, `Agenda/Dia.tsx`, `Agenda/FormTarefa.tsx`, `Agenda/Listas.tsx`
- `frontend/src/api.ts`, `frontend/src/ws.ts`, `frontend/src/estilo/tema.css`
- Abas Conversa e Ajustes como esqueleto vazio.

## Passos
1. WebSocket no backend com verificação de `?token=`; emitir `tarefas` quando o serviço mudar algo.
2. Cliente de API e de WebSocket na tela (reconexão simples).
3. Tema (cores, fonte embutida, foco visível, `prefers-reduced-motion`).
4. Calendário do mês (semana começando na segunda), navegação ‹ hoje ›, títulos truncados com reticências.
5. Coluna do dia: tarefas com hora e sem hora, concluir (○), nova tarefa, listas Atrasadas e Sem data.
6. Formulário de criar/editar (título, descrição, data, hora, prioridade, repetição, lembrete), mostrando erros da API.
7. Excluir com aviso "Desfazer" (chama `/api/tarefas/desfazer`).
8. Navegação completa por teclado (setas no calendário, Enter abre o dia, Esc fecha formulário).
9. Capturas de tela em 1080×720 e 800×600 com um mês carregado de tarefas e títulos longos.

## Pronto quando
- [x] criar, editar, concluir, reabrir e excluir com Desfazer funcionam
- [x] mudança feita por outra via (ex.: chamada HTTP) aparece sozinha pelo evento `tarefas`
- [x] tudo funciona só pelo teclado, com foco visível
- [x] mês com muitas tarefas e títulos longos não quebra o layout
- [x] capturas conferidas em 1080×720 e 800×600
- [x] telas vazias orientam o que fazer
- [x] atrasadas em coral; sem maiúsculas, gradiente nem animação de entrada
- [x] `npm run tipos` e `npm run teste` passam

## Como foi verificado (2026-12-23)
- App construído (`npm run construir`) e aberto com dados separados (`--user-data-dir` na pasta de rascunho), controlado pelo protocolo DevTools: 59 tarefas em dezembro (dia 15 com 9, títulos longos, concluídas, repetição, prioridade alta), capturas em 1080×720 e 800×600.
- Só teclado: Tab chega às abas, ‹ hoje ›, ao dia selecionado e às tarefas; setas, Page Up/Down, Home/End no calendário; Enter abre o dia e edita; Esc fecha o formulário; Espaço conclui e reabre; Delete exclui e o foco vai para "Desfazer"; Ctrl+Z também desfaz.
- `fetch` cru para `POST /api/tarefas` (fora das funções da tela) fez a tarefa aparecer sozinha pelo evento `tarefas`.
- Erros da API aparecem no formulário (título vazio, título com 201 caracteres, data inexistente).
- `npm run dev` abriu o painel com o banco real (vazio) e o WebSocket conectado.

## Roteiro para o Vitor
1. `npm run dev`. O painel abre na aba Agenda, no mês atual, com "conectado, sem voz por enquanto" no topo.
2. Clique em um dia e em "+ Nova tarefa". Cadastre a sua semana de verdade: título, dia, hora, repetição, lembrete. Dia em branco manda a tarefa para "Sem data".
3. Clique no título de uma tarefa para editar. Clique em ○ para concluir (vira ●) e de novo para reabrir.
4. Clique em × (ou Delete no título) para excluir e depois em "Desfazer" no aviso de baixo (ou Ctrl+Z).
5. Sem mouse: Tab até o calendário, setas mudam o dia, Page Up/Down mudam o mês, Enter abre o dia, Esc fecha o formulário.
6. Diminua a janela até o mínimo: nada deve se sobrepor; títulos longos terminam em "…" e o "+N" mostra quantas não couberam.
7. Tarefas com hora já passada (ou dia passado, sem hora) ficam em coral e aparecem em "Atrasadas".
