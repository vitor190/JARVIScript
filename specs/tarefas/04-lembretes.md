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
- [ ] cada lembrete toca uma vez só (teste)
- [ ] teste: antecedência (ex.: 15 min antes)
- [ ] teste: soneca de 10 minutos toca de novo
- [ ] teste: perdidos com o PC desligado são avisados juntos ao abrir
- [ ] teste: tarefa remarcada (data/hora/antecedência) toca de novo no novo horário
- [ ] notificação do Windows aparece com o nome do app (`setAppUserModelId`)
- [ ] com o painel fechado, o lembrete ainda chega
- [ ] `npm run tipos` e `npm run teste` passam
