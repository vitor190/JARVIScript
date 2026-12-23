# Tarefa 04: Lembretes

## Texto da tarefa
**Objetivo:** avisar na hora certa.
**Fazer:** verificação a cada 5 s; notificação do Windows (com `setAppUserModelId`); soneca de 10 minutos; lembretes perdidos com o PC desligado avisados juntos ao abrir.
**Pronto quando:** cada lembrete toca uma vez só; testes cobrem antecedência, soneca, perdido e remarcado.
**Vitor testa:** cria um lembrete para daqui a 2 minutos e fecha o painel.

## Specs que ela usa
- `specs/02-contratos.md`: 5.1 (regras de lembrete), 5.3 (eventos `aviso`, `tarefas`).
- `specs/03-interface.md`: fechar o painel não encerra o app.

### Trechos essenciais (5.1)
- `lembreteMin`: antecedência em minutos; 0 = na hora; null = sem lembrete. `lembrarEm`: AAAA-MM-DDTHH:MM, calculado. `lembradoEm`: quando avisou.
- Lembrete em tarefa sem hora toca às 09:00 do dia.
- Se a antecedência já passou mas o compromisso não, avisa na hora do compromisso.
- Mudar data, hora ou antecedência arma o lembrete de novo.
- Adiar (soneca) muda só `lembrarEm`.

## Arquivos previstos
- `backend/src/lembretes/lembretes.service.ts` (verificação a cada 5 s, relógio injetável)
- `electron/main.ts` (notificação, `app.setAppUserModelId`, botão de soneca, manter app vivo ao fechar o painel)
- `backend/test/lembretes.test.ts`

## Passos
1. Função que escolhe lembretes vencidos (`lembrarEm <= agora`, `lembradoEm` nulo, pendente, não excluída).
2. Marcar `lembradoEm` antes de avisar, para não tocar duas vezes.
3. Ao iniciar: juntar os perdidos num único aviso ("Enquanto o computador estava desligado…").
4. Backend envia o lembrete ao processo principal; Electron mostra `Notification` com ação "Adiar 10 min" e clique que abre o painel.
5. Soneca: `lembrarEm = agora + 10 min`, `lembradoEm = null`.
6. Fechar o painel esconde a janela em vez de encerrar (o app fica vivo; bandeja completa é Tarefa 10, mas deixe um jeito de sair).
7. Testes com relógio controlável.

## Pronto quando
- [x] cada lembrete toca uma vez só (teste)
- [x] teste: antecedência (ex.: 15 min antes)
- [x] teste: soneca de 10 minutos toca de novo
- [x] teste: perdidos com o PC desligado são avisados juntos ao abrir
- [x] teste: tarefa remarcada (data/hora/antecedência) toca de novo no novo horário
- [x] notificação do Windows aparece com o nome do app (`setAppUserModelId`) — *ver nota abaixo*
- [x] com o painel fechado, o lembrete ainda chega
- [x] `npm run tipos` e `npm run teste` passam

### Como foi conferido (2026-12-23, Windows 10, app compilado com pasta de dados separada)
- Testes automáticos em `backend/test/lembretes.test.ts` (relógio controlável): uma vez só, antecedência, 09:00 sem hora, antecedência passada, soneca, perdidos ao reabrir o banco, remarcado por data/hora/antecedência, textos.
- Na prática: tarefa para o minuto seguinte, painel fechado → a notificação "Lembrete: Teste do lembrete · Hoje às 04:20 · …" apareceu no canto da tela com "Adiar 10 min"; o clique em "Adiar 10 min" mudou `lembrarEm` para 04:30 e zerou `lembradoEm`, e às 04:30 tocou de novo. Fechar no X escondeu o painel (app vivo) e mostrou "O Jarvis continua rodando"; abrir o app de novo trouxe o painel de volta; "Sair" encerrou tudo.
- **Nome do app:** rodando sem instalar, o Windows mostra "Electron" no cabeçalho, porque o nome vem do atalho do menu Iniciar com o mesmo id (`br.vitor.jarvisscript`), que só o instalador cria (`WinShell::SetLnkAUMI` do electron-builder). Com o id registrado com o nome "Jarvis Script" (teste temporário no registro, desfeito depois), a notificação mostrou "Jarvis Script". Falta o Vitor confirmar no app instalado (roteiro abaixo).

### Roteiro para o Vitor
1. `npm run exe`, instale `executavel/Jarvis Script Setup *.exe` e abra pelo atalho.
2. Crie uma tarefa para daqui a 2 minutos e feche o painel no X. Deve aparecer "O Jarvis continua rodando".
3. Na hora, a notificação "Lembrete: …" aparece com o nome **Jarvis Script** no topo. Clique em "Adiar 10 min": 10 minutos depois ela volta (uma vez só).
4. Clique no corpo de uma notificação: o painel abre.
5. Crie uma tarefa para daqui a 2 minutos, clique em "Sair" no painel e espere 5 minutos. Ao abrir o app, chega um único aviso "Enquanto o computador estava desligado…" com ela.
6. Se nada aparecer: Configurações → Sistema → Notificações (o Jarvis Script precisa estar ligado) e o Assistente de foco desligado.
