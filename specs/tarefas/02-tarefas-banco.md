# Tarefa 02: Tarefas e banco

## Texto da tarefa
**Objetivo:** guardar tarefas com todas as regras de 5.1.
**Fazer:** `shared/` (tipos e datas), banco com migrações, serviço e rotas de tarefas, `config`.
**Pronto quando:** testes cobrem cada regra de 5.1, com relógio controlável; os dados continuam lá depois de reiniciar.
**Vitor testa:** cria uma tarefa por uma chamada de exemplo que você vai fornecer.

## Specs que ela usa
- `specs/02-contratos.md`: 5.1 Dados e 5.2 API HTTP (rotas de tarefas e de config; `testar-chave` e `conversa` ficam para depois).
- `specs/00-visao.md`: banco `node:sqlite` [testado].

### Trechos essenciais (copiados de 5.1)
```ts
type Prioridade = 'baixa' | 'normal' | 'alta';
type Repeticao = 'nenhuma' | 'diaria' | 'dias_uteis' | 'semanal' | 'mensal';

// Datas sempre no fuso local, como texto: data AAAA-MM-DD, hora HH:MM.
interface Tarefa {
  id: number;
  titulo: string;
  descricao: string;
  data: string | null;
  hora: string | null;
  prioridade: Prioridade;
  repeticao: Repeticao;
  lembreteMin: number | null;  // antecedência em minutos; 0 = na hora; null = sem lembrete
  lembrarEm: string | null;    // AAAA-MM-DDTHH:MM, calculado
  lembradoEm: string | null;
  status: 'pendente' | 'concluida';
  criadaEm: string;
  concluidaEm: string | null;
}
```
A tabela tem também `excluidaEm` (exclusão reversível, nunca exposta). Outras tabelas: `mensagens` (autor, texto, fonte, em) e `config` (chave, valor em JSON). Controle a versão do banco com `PRAGMA user_version` e migrações em lista. O arquivo fica em `app.getPath('userData')`.

**Regras de tarefa**
- Hora sem data: hoje, se ainda não passou; senão, amanhã.
- Tarefa nova com hora e sem falar de lembrete: `lembreteMin = 0`. Sem hora: `null`.
- Lembrete em tarefa sem hora toca às 09:00 do dia.
- Se a antecedência já passou mas o compromisso não, avisa na hora do compromisso.
- Mudar data, hora ou antecedência arma o lembrete de novo.
- Adiar (soneca) muda só `lembrarEm`.
- Concluir tarefa que repete cria a próxima ocorrência, pulando as que ficaram no passado. Mensal no dia 31 cai no último dia do mês mais curto.
- Título de 1 a 200 caracteres. Recuse data inexistente (31/02) e hora inválida com mensagem clara.

**Rotas (5.2)**
| Método e rota | Uso |
|---|---|
| `GET /api/tarefas?de=&ate=` | Lista por período; sem filtro, todas |
| `POST /api/tarefas` | Cria |
| `PATCH /api/tarefas/:id` | Altera só os campos enviados; `null` limpa data ou hora |
| `POST /api/tarefas/:id/concluir` e `/reabrir` | Muda o status |
| `DELETE /api/tarefas/:id` e `POST /api/tarefas/desfazer` | Exclui e recupera a última |
| `GET /api/config`, `PATCH /api/config` | Ajustes, `temChave` e uso da IA no dia |

## Arquivos previstos
- `shared/tipos.ts`, `shared/datas.ts` (validar data/hora, somar dias/meses, próximo dia útil, último dia do mês)
- `backend/src/banco/banco.ts` (abre o arquivo, migrações com `user_version`)
- `backend/src/relogio.ts` (relógio injetável)
- `backend/src/tarefas/tarefas.service.ts`, `tarefas.controller.ts`, `regras.ts`
- `backend/src/config/config.service.ts`, `config.controller.ts`
- `backend/test/tarefas.test.ts`, `backend/test/datas.test.ts`, `backend/test/banco.test.ts`

## Passos
1. Tipos e funções de data em `shared/`, puras e testadas.
2. Banco: migração 1 cria `tarefas` (com `excluidaEm`), `mensagens`, `config`; `user_version` = 1.
3. Relógio controlável injetado no serviço.
4. Serviço de tarefas com todas as regras; cálculo de `lembrarEm` numa função pura.
5. Rotas HTTP com validação e mensagens de erro claras em português (400).
6. Config: chave/valor JSON com valores padrão; `temChave` e uso da IA no dia por enquanto fixos/zerados.
7. Emitir evento interno de "tarefas mudaram" (servirá ao WebSocket na Tarefa 03).
8. Teste de persistência: fechar e reabrir o banco num arquivo temporário.
9. Fornecer ao Vitor um exemplo de chamada (PowerShell `Invoke-RestMethod` com o token, ou botão de teste) para criar uma tarefa.

## Pronto quando
- [x] teste: hora sem data vira hoje (se ainda não passou) ou amanhã
- [x] teste: tarefa nova com hora e sem lembrete → `lembreteMin = 0`; sem hora → `null`
- [x] teste: lembrete em tarefa sem hora → 09:00 do dia
- [x] teste: antecedência já passada mas compromisso futuro → avisa na hora do compromisso
- [x] teste: mudar data, hora ou antecedência rearma o lembrete (`lembradoEm` limpo, `lembrarEm` recalculado)
- [x] teste: adiar muda só `lembrarEm`
- [x] teste: concluir tarefa repetida cria a próxima ocorrência pulando as passadas (diária, dias úteis, semanal, mensal)
- [x] teste: mensal no dia 31 cai no último dia do mês mais curto
- [x] teste: título de 1 a 200; 31/02 e hora inválida recusadas com mensagem clara
- [x] teste: excluir e desfazer recuperam a última excluída; `excluidaEm` nunca aparece na API
- [x] teste: `PATCH` com `null` limpa data/hora; campos não enviados ficam como estavam
- [x] os dados continuam lá depois de reiniciar (teste e `npm run dev` duas vezes)
- [x] migrações com `PRAGMA user_version`
- [x] `npm run tipos` e `npm run teste` passam

## Observação (2026-12-23)
- Verificado: 43 testes passam (`backend/test/datas.test.ts`, `banco.test.ts`, `tarefas.test.ts`, `config.test.ts`, `token.test.ts`), com `RelogioControlavel` fixo em qua 23/12/2026 14:00.
- Na prática: `npm run dev`, botão "Criar tarefa de teste" clicado duas vezes, app fechado e aberto de novo: as duas tarefas continuam lá. O banco fica em `%APPDATA%\Jarvis Script\jarvis.db` com `user_version = 1`. Também abre no modo construído (`npm run construir` + `app://`).

**Roteiro para o Vitor**
1. `npm run dev`. A janela mostra "Jarvis no ar", o número de tarefas guardadas e o botão **Criar tarefa de teste**.
2. Clique no botão: a tarefa aparece na lista.
3. Feche a janela, rode `npm run dev` de novo: a tarefa continua lá.
4. Para chamar a API na mão (PowerShell), o token aparece no DevTools da janela (Ctrl+Shift+I, aba Console): `await window.jarvis.obterConexao()`. Depois:
   ```powershell
   $endereco = 'http://127.0.0.1:PORTA'   # o "endereco" do passo anterior
   $token = 'TOKEN'                       # o "token" do passo anterior
   Invoke-RestMethod -Method Post -Uri "$endereco/api/tarefas" -Headers @{ 'x-jarvis-token' = $token } `
     -ContentType 'application/json; charset=utf-8' `
     -Body '{"titulo":"Ligar para o dentista","data":"2026-12-24","hora":"15:00"}'
   Invoke-RestMethod -Uri "$endereco/api/tarefas" -Headers @{ 'x-jarvis-token' = $token }
   ```
   A resposta traz `lembreteMin: 0` e `lembrarEm: 2026-12-24T15:00`. Com `"data":"2026-02-31"` a resposta é 400 com "A data 31/02/2026 não existe no calendário." O token muda a cada abertura do app. (Este passo 4 não foi executado por mim; a mesma chamada é coberta pelos testes automáticos.)
