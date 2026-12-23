# Tarefa 12: Instalador final

## Texto da tarefa
**Objetivo:** o `.exe` pronto para instalar em qualquer Windows 10 ou 11 de 64 bits.
**Fazer:** ícone próprio; modelos em `extraResources`; versões instalador e portátil; `README.md`; `LICENCAS.md` com as bibliotecas e os modelos de voz, conferidas na origem.
**Pronto quando:** instala e funciona num usuário sem Node e, fora a IA, sem internet; desinstalar pergunta sobre os dados; nenhuma chave nem token foi parar no pacote.
**Vitor testa:** `npm run exe`, instala pelo arquivo em `executavel/` e reinicia o PC com "iniciar com o Windows" ligado.

## Specs que ela usa
- `specs/01-arquitetura.md`: pastas, comandos, segurança.
- `specs/00-visao.md`: armadilhas de empacotamento, fora do escopo.
- `specs/03-interface.md`: identidade visual (ícone).
- Seção 8 do `JARVIS-SPEC.md` (riscos), transcrita abaixo.

### Trechos essenciais
- Empacotamento: `asarUnpack: ["node_modules/sherpa-onnx-*/**"]` e `npmRebuild: false`. Saída em `executavel/`.
- Ícone com identidade própria: nada de HUD azul, reator, círculos de ficção científica ou logotipos. Latão `#F2B65A` sobre verde-garrafa `#14201F`.
- A chave da OpenRouter nunca vai para o banco, para o log, para a tela nem para o Git (nem para o pacote).

**Riscos (seção 8)**
| Risco | Resposta |
|---|---|
| Sotaque ou microfone ruim atrapalham o "Jarvis" | Clique e atalho funcionam sempre; a tabela de ativação cresce com os erros reais |
| 50 pedidos por dia acabam | Plano B local, contador visível |
| Modelo grátis lento ou confuso | Limite de 25 s, validação, plano B; dá para fixar um modelo `:free` em Ajustes |
| Antivírus ou SmartScreen reclamam | Esperado sem assinatura; README explica |
| Pasta do usuário com acento impede a voz de carregar | Testar na Tarefa 12; se falhar, copiar os modelos para `%ProgramData%` |
| Uso comercial no futuro | "Jarvis" é associado à Marvel: troque o nome antes de vender. O conversor de fonemas (espeak-ng) é GPL: reveja a licença antes de distribuir |

## Arquivos previstos
- `icones/icone.ico`, `icones/icone.png`, `icones/bandeja.png`
- configuração do `electron-builder` (NSIS + portable, `extraResources: modelos`)
- `build/instalador.nsh` (perguntar sobre apagar os dados ao desinstalar)
- `README.md`, `LICENCAS.md`

## Passos
1. Desenhar o ícone (SVG → PNG/ICO) e aplicar em app, instalador e bandeja.
2. Modelos em `extraResources`; caminho dos modelos resolvido por `process.resourcesPath` no pacote.
3. Alvos NSIS (por usuário, português) e portátil.
4. Desinstalador pergunta se apaga os dados em `userData`.
5. Testar caminho com acento (usuário/pasta com "ç" ou "ã"); se a voz falhar, copiar modelos para `%ProgramData%` e registrar em decisoes.md.
6. Inspecionar o pacote (`asar list`, busca por "sk-or", token, `.env`) para garantir que não há segredos.
7. `README.md`: instalar, SmartScreen (*Mais informações, Executar assim mesmo*), chave grátis, privacidade, comandos de desenvolvimento.
8. `LICENCAS.md`: licenças conferidas na origem das bibliotecas e dos modelos (sherpa-onnx, NeMo FastConformer pt, Piper faber, Silero VAD, espeak-ng GPL, Instrument Sans, Electron etc.).

## Pronto quando
- [ ] instala e funciona num usuário sem Node
- [ ] fora a IA, funciona sem internet (modelos vêm no pacote)
- [ ] versões instalador e portátil geradas em `executavel/`
- [ ] desinstalar pergunta sobre os dados
- [ ] nenhuma chave nem token no pacote (conferido)
- [ ] pasta com acento testada
- [ ] ícone próprio no app, instalador e bandeja
- [ ] `README.md` e `LICENCAS.md` escritos, licenças conferidas na origem
- [ ] `npm run tipos` e `npm run teste` passam
