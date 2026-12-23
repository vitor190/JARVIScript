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
- [ ] todos os ajustes da lista existem
- [ ] cada ajuste vale na hora, sem reiniciar
- [ ] cada ajuste sobrevive ao reinício
- [ ] dá para pular a chave e usar o modo local
- [ ] aviso de privacidade da IA visível, com opção de desligar
- [ ] boas-vindas em 3 passos só na primeira abertura; reaparece após apagar os dados
- [ ] `npm run tipos` e `npm run teste` passam
