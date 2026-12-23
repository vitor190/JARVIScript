---
name: tarefa
description: Executa uma tarefa do projeto Jarvis Script pelo número
disable-model-invocation: true
---
Execute a tarefa $ARGUMENTS do projeto.

1. Leia specs/PROGRESSO.md. Se uma tarefa anterior não estiver pronta, avise e pare.
2. Leia o arquivo da tarefa em specs/tarefas/ e só as specs que ele cita.
3. Olhe o código existente que será tocado. Apresente um plano curto e siga.
4. Marque a tarefa como em andamento e implemente somente o que ela pede.
5. Escreva ou atualize os testes. Rode npm run tipos e npm run teste até passarem.
6. Confira cada critério de "Pronto quando" na prática e marque as caixas.
   Se um critério não puder ser verificado por você, diga qual e por quê.
7. Atualize PROGRESSO.md e, se preciso, decisoes.md. Faça um commit: "tarefa NN: resumo".
8. Pare. Responda com: o que ficou pronto, o que o Vitor deve testar agora
   e qual é a próxima tarefa.
