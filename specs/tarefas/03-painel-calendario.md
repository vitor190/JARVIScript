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
- [ ] criar, editar, concluir, reabrir e excluir com Desfazer funcionam
- [ ] mudança feita por outra via (ex.: chamada HTTP) aparece sozinha pelo evento `tarefas`
- [ ] tudo funciona só pelo teclado, com foco visível
- [ ] mês com muitas tarefas e títulos longos não quebra o layout
- [ ] capturas conferidas em 1080×720 e 800×600
- [ ] telas vazias orientam o que fazer
- [ ] atrasadas em coral; sem maiúsculas, gradiente nem animação de entrada
- [ ] `npm run tipos` e `npm run teste` passam
