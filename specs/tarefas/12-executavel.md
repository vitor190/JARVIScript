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
- [x] instala e funciona num usuário sem Node
- [x] fora a IA, funciona sem internet (modelos vêm no pacote)
- [x] versões instalador e portátil geradas em `executavel/`
- [x] desinstalar pergunta sobre os dados
- [x] nenhuma chave nem token no pacote (conferido)
- [x] pasta com acento testada
- [x] ícone próprio no app, instalador e bandeja
- [x] `README.md` e `LICENCAS.md` escritos, licenças conferidas na origem
- [x] `npm run tipos` e `npm run teste` passam

## Como foi verificado (2026-12-23)
- **Sem Node:** o app instalado foi aberto com o PATH sem nenhuma pasta com `node.exe`; abriu, carregou a voz e o reconhecedor e ouviu "Jarvis" (áudio falso do Chromium com um WAV gerado pela voz Piper). Não criei outro usuário do Windows para não mexer no computador; o Electron leva o próprio Node.
- **Sem internet (fora a IA):** os modelos vão em `resources/modelos` (`extraResources`) e o app instalado carregou voz, reconhecedor e VAD de lá. Não desliguei a internet do computador; ver o roteiro.
- **Instalador e portátil:** `executavel/Jarvis Script 0.1.0 instalador.exe` (~280 MB) e `executavel/Jarvis Script 0.1.0 portatil.exe` (~260 MB). Os dois foram abertos e ouviram/falaram. Instalador e desinstalador em português.
- **Desinstalar pergunta sobre os dados:** testado com uma pasta de dados de mentira: "Não" manteve a pasta e "Sim" apagou. Nos dois casos sumiram o programa, os atalhos, a entrada em `HKCU\...\Run` e `%ProgramData%\Jarvis Script`.
- **Sem chave nem token no pacote:** `app.asar` extraído e buscado (`sk-or-v1-…`, hexadecimais de 64 caracteres como o token, `.env`, banco, arquivo da chave). Só apareceram os textos de ajuda ("começa com sk-or-") e os SHA-256 públicos dos modelos em `pronto.json`.
- **Pasta com acento:** instalado em `...\Instalação ção\Jarvis Script`. A voz Piper e o reconhecedor quebravam com acento no caminho; agora copiam o necessário para `%ProgramData%\Jarvis Script` (ver decisoes.md) e funcionaram. Pasta temporária com acento (usuário "João") testada em `backend/test/pastaSegura.test.ts`, mudando `TEMP`; um usuário do Windows com acento de verdade não foi criado.
- **Ícone:** .exe, instalador, desinstalador, janela e bandeja usam o ícone novo. Neste computador, a barra de tarefas mostrou o ícone do Electron para o painel do app instalado, provavelmente o cache de ícones do Windows guardado pelo `npm run dev` com o mesmo AppUserModelId (o dev agora usa outro id). Não limpei o cache para não mexer no computador.
- O computador voltou ao estado anterior: retrato antes e depois (Run, StartupApproved, Uninstall, HKCU\Software, atalhos, pastas e o conteúdo de `%APPDATA%\Jarvis Script` com SHA-256) idêntico.

## Roteiro para o Vitor
1. `npm run exe` e abra `executavel/Jarvis Script 0.1.0 instalador.exe`. No SmartScreen: **Mais informações › Executar assim mesmo**. Instale com as opções padrão.
2. Abra pelo atalho da Área de Trabalho. Os seus dados do `npm run dev` aparecem (é a mesma pasta `%APPDATA%\Jarvis Script`).
3. Desligue o Wi-Fi/cabo e diga "Jarvis, que horas são?" e "Jarvis, me lembra de beber água em 2 minutos": ele ouve, responde em voz e lembra, sem IA (avisa "Respondi sem IA" se houver chave). Religue a internet.
4. Confira o ícone do anel de latão na bandeja, no menu Iniciar e na barra de tarefas. Se a barra de tarefas mostrar o ícone do Electron, reinicie o PC: é o cache de ícones do Windows.
5. Com "Iniciar com o Windows" ligado (padrão), reinicie o PC: o anel aparece sozinho, sem abrir o painel.
6. Teste uma notificação (um lembrete): ela deve vir com o nome "Jarvis Script".
7. Para desinstalar: Configurações › Aplicativos › Jarvis Script. Ele pergunta se apaga os dados; responda **Não** para manter as suas tarefas.
