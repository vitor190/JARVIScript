# Tarefa 05: Entender português sem IA

## Texto da tarefa
**Objetivo:** o plano B da seção 5.6.
**Fazer:** `extrairTempo`, `interpretar`, resumos falados; aba Conversa e campo de texto ligados a `/api/conversa`.
**Pronto quando:** todas as frases da tabela 5.6 passam em teste.
**Vitor testa:** digita "me lembra de beber água às 16h" e "o que tenho hoje?".

## Specs que ela usa
- `specs/02-contratos.md`: 5.6 (interpretador local), 5.5 (formato `{ fala, acoes }` e tipos de ação), 5.2 (`/api/conversa`), 5.3 (evento `resposta` com `fonte`), 5.1 (regras de tarefa).
- `specs/03-interface.md`: aba Conversa, campo "Escreva um pedido…".

### Trechos essenciais
Função pura `interpretar(texto, contexto) → { fala, acoes } | null`, no mesmo formato da IA. Considere hoje = quarta-feira, 23/12/2026, 14:00:

| Frase | Resultado |
|---|---|
| me lembra de ligar pro dentista amanhã às três da tarde | criar "Ligar pro dentista", 24/12, 15:00 |
| cria uma tarefa: estudar NoSQL na sexta-feira às dezenove e trinta | criar "Estudar NoSQL", 25/12, 19:30 |
| me lembra daqui a 10 minutos de tirar o bolo do forno | criar "Tirar o bolo do forno", 23/12, 14:10 |
| me lembre de tomar água todo dia às 9h | criar "Tomar água", 09:00, diária |
| anota aí: pagar o aluguel dia 5 | criar "Pagar o aluguel", 05/01/2027 |
| marca a tarefa entregar relatório como concluída | concluir |
| apaga a tarefa do dentista | excluir |
| muda o dentista para sexta às 10h | atualizar, 25/12, 10:00 |
| adia 15 minutos | adiar a última lembrada |
| qual a tarefa que eu tenho que fazer hoje? | resumo do dia, citando as atrasadas |
| o que tenho marcado esta semana? / qual a próxima tarefa? | resumos |
| que horas são? / que dia é hoje? | resposta direta |
| qual a capital da França? | `null` |

Trate também: depois de amanhã, "25/12", "dia vinte e cinco de janeiro", meio-dia, "8 e meia da manhã", "daqui a uma hora e meia", "toda segunda". Hora de 1 a 6 sem período = tarde. A busca de tarefa pelo nome tolera pequenos erros de transcrição.

Formato de ação (5.5): `{ tipo, id, titulo, descricao, data, hora, prioridade, repeticao, lembreteMin, minutos }`; `tipo`: `criar`, `atualizar`, `concluir`, `reabrir`, `excluir`, `adiar` (usa `minutos`), `desfazer`. `null` = não mencionado; `""` em data ou hora = apagar.

Regra "Nunca mente": se uma ação falhar, a fala vira "Não consegui fazer isso" e o motivo.

Exemplo de fala de resumo (seção 2): "Para hoje, senhor, há duas tarefas: às 15 e 30, entregar relatório; e estudar NoSQL."

## Arquivos previstos
- `shared/interpretador/extrairTempo.ts`, `numeros.ts` (números por extenso), `interpretar.ts`, `resumos.ts`, `buscaTarefa.ts` (distância de edição)
- `backend/src/assistente/assistente.service.ts` (recebe texto, chama `interpretar`, executa ações, grava `mensagens`)
- `backend/src/conversa/conversa.controller.ts` (`GET`, `POST`, `DELETE /api/conversa`)
- `frontend/src/painel/Conversa.tsx`, campo de pedido no topo do painel
- `backend/test/interpretar.test.ts`, `extrairTempo.test.ts`

## Passos
1. Números por extenso (um…trinta, dezenove e trinta, meia, meio-dia).
2. `extrairTempo`: datas relativas e absolutas, dias da semana, horas, "daqui a", repetições, período do dia, regra 1–6 = tarde.
3. `interpretar`: intenções (criar, concluir, excluir, atualizar, adiar, resumos, hora/dia) e extração do título (maiúscula inicial, sem "de", "a tarefa").
4. Busca de tarefa por nome tolerante a erros.
5. Resumos falados (dia com atrasadas, semana, próxima).
6. Serviço do assistente executa as ações pelas mesmas regras da API e ajusta a fala em caso de falha.
7. `/api/conversa` e aba Conversa; evento `resposta` com `fonte: 'local'`.
8. Testes com o relógio fixo em 23/12/2026 14:00.

## Pronto quando
- [x] todas as frases da tabela 5.6 passam em teste
- [x] os casos extras (depois de amanhã, 25/12, dia vinte e cinco de janeiro, meio-dia, 8 e meia da manhã, daqui a uma hora e meia, toda segunda, 1–6 = tarde) passam em teste
- [x] busca por nome tolera pequenos erros (teste)
- [x] ação que falha muda a fala para "Não consegui fazer isso" + motivo (teste)
- [x] aba Conversa mostra histórico; campo de texto envia pedido; limpar conversa funciona
- [x] `npm run tipos` e `npm run teste` passam

## Verificação (2026-12-23)
- Testes: `backend/test/interpretar.test.ts` (todas as frases da tabela 5.6, casos extras, busca tolerante, resumos), `backend/test/extrairTempo.test.ts` (números, datas, horas, repetições) e `backend/test/conversa.test.ts` (rotas `/api/conversa`, execução das ações, "Não consegui fazer isso" + motivo, evento `resposta` com `fonte: 'local'`). Relógio fixo em 23/12/2026 14:00. `npm run tipos` e `npm run teste` (119 testes) passam.
- No app (Electron com pasta de dados separada): digitar "me lembra de beber água às 16h" + Enter criou a tarefa (apareceu na Agenda às 16:00) e mostrou a resposta sob o topo; "o que tenho hoje?" respondeu o resumo; a aba Conversa mostrou o histórico com o selo "sem IA", que continua lá depois de recarregar a tela; "Limpar conversa" esvaziou a tela e o banco.

## Roteiro para o Vitor
1. `npm run dev`. No campo "Escreva um pedido…" no alto, digite `me lembra de beber água às 16h` e tecle Enter. Deve aparecer, logo abaixo do topo, "Anotado, senhor: beber água, hoje às 16:00." (ou "amanhã", se já passou das 16h), e a tarefa na Agenda.
2. Digite `o que tenho hoje?`. A resposta lista as tarefas de hoje e, se houver, as atrasadas.
3. Experimente: `muda beber água para amanhã às 10h`, `marca beber água como feita`, `apaga a tarefa beber água` e depois `desfaz`, `qual a próxima tarefa?`, `que horas são?`.
4. Abra a aba Conversa: o histórico está lá, com "sem IA" em cada resposta. "Limpar conversa" apaga tudo.
5. `qual a capital da França?` responde que sem a IA ele ainda não sabe; a IA chega na Tarefa 06.

