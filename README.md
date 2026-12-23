# Jarvis Script

Assistente de tarefas por voz, em português, que fica em segundo plano no Windows e não custa nada.
Você diz "Jarvis, marca dentista amanhã às três da tarde" e ele anota, lembra na hora certa e responde em voz alta.
Também dá para clicar no anel, usar o atalho (`Ctrl+Shift+J`) ou digitar no painel.

- Funciona sem internet: ouvir, falar e entender os comandos principais acontecem no seu computador.
- A IA (opcional, grátis) só deixa as respostas mais espertas. Sem ela, o Jarvis continua funcionando.
- O áudio nunca sai do computador. O que foi ouvido sem a palavra "Jarvis" é descartado na hora.

## Instalar

Precisa de Windows 10 ou 11 de 64 bits. Não precisa de Node, de administrador nem de internet.

1. Pegue o arquivo **`Jarvis Script 0.1.0 instalador.exe`** (na pasta `executavel/`, depois de rodar `npm run exe`).
2. Abra. O Windows pode mostrar **"O Windows protegeu o computador"** (SmartScreen). É esperado: o instalador não
   tem assinatura digital, que é paga. Clique em **Mais informações** e depois em **Executar assim mesmo**.
   Alguns antivírus também desconfiam de programas sem assinatura; se o seu reclamar, libere o arquivo.
3. Escolha a pasta (o padrão serve) e conclua. Ele cria atalhos na Área de Trabalho e no Menu Iniciar.
4. Na primeira abertura, as boas-vindas pedem três coisas: liberar o microfone, a chave da IA (pode pular) e
   ouvir a voz.

Há também **`Jarvis Script 0.1.0 portatil.exe`**: roda sem instalar (por exemplo, de um pendrive). Ele abre mais
devagar, porque se descompacta a cada abertura, e as notificações aparecem com outro nome, porque o nome do app
nas notificações vem do atalho que o instalador cria. Para uso diário, prefira o instalador.

### O que fica no computador

| O quê | Onde |
|---|---|
| Programa e modelos de voz (~210 MB) | `%LOCALAPPDATA%\Programs\Jarvis Script` (ou a pasta escolhida) |
| Seus dados: tarefas, conversas, ajustes, chave cifrada | `%APPDATA%\Jarvis Script` |
| Iniciar com o Windows (ligado por padrão, desliga em Ajustes) | Entrada "Jarvis Script" em `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` |
| Só se a pasta do programa ou do usuário tiver acento: cópia do conversor de fonemas | `%ProgramData%\Jarvis Script` |

### Desinstalar

Configurações do Windows › Aplicativos › **Jarvis Script** › Desinstalar. O desinstalador tira o Jarvis da
inicialização do Windows e **pergunta se apaga os seus dados**. "Não" mantém tudo: se instalar de novo, as tarefas
voltam como estavam.

## Usar

- **Anel de latão** (canto da tela): é o Jarvis. Clique para falar, clique duplo para abrir o painel, botão
  direito para o menu. Arraste para onde quiser.
- **Ícone na bandeja** (perto do relógio): abre o painel, fala, silencia o microfone ou sai do Jarvis.
- **Painel**: calendário do mês, tarefas do dia, atrasadas, conversa e Ajustes. Fechar o painel não fecha o
  Jarvis; ele segue na bandeja.
- **Voz**: diga "Jarvis" e o pedido na mesma frase, ou só "Jarvis" e espere o "Sim, senhor?". Exemplos:
  "Jarvis, me lembra de pagar a luz sexta às nove", "Jarvis, o que tenho hoje?", "Jarvis, marca como feita a
  reunião", "Jarvis, que horas são?". Para cancelar: "deixa pra lá".

### IA grátis (opcional)

1. Crie uma conta grátis em **openrouter.ai** (sem cartão) e abra **openrouter.ai/keys**.
2. Crie uma chave e cole em Ajustes › IA (ou no passo 2 das boas-vindas).
3. O Jarvis só aceita modelos grátis (`openrouter/free` ou terminados em `:free`): não há como gerar custo.
   A conta grátis tem 50 pedidos por dia; o contador aparece em Ajustes. Acabou, sem internet ou sem chave:
   ele responde com o interpretador local e avisa.

### Privacidade

- O reconhecimento de voz, a voz do Jarvis e o detector de fala rodam no seu computador (sherpa-onnx).
- Para a IA vai só o **texto** do pedido e o resumo das suas tarefas necessário para responder. Áudio, nunca.
- Fala sem "Jarvis" é descartada sem gravar nem registrar.
- A chave da IA é cifrada pelo Windows (`safeStorage`) e não vai para o banco, para o log nem para a tela.
- O servidor interno só atende o próprio computador (`127.0.0.1`), com uma senha nova a cada abertura.

## Como funciona por dentro

```
Jarvis Script.exe (Electron)
 ├─ processo principal: bandeja, atalho global, notificações, janelas, chave cifrada, iniciar com o Windows
 ├─ janela do anel (React): microfone e alto-falante
 ├─ janela do painel (React): calendário, tarefas, conversa, ajustes
 └─ backend NestJS (utilityProcess) em 127.0.0.1:<porta livre>, HTTP /api + WebSocket /ws com token
     ├─ tarefas, lembretes, ajustes → SQLite (node:sqlite) em %APPDATA%\Jarvis Script
     ├─ assistente → OpenRouter grátis (um pedido por comando); plano B: interpretador local em português
     └─ voz → sherpa-onnx: Silero VAD (quando alguém fala), NeMo FastConformer pt (fala → texto),
              Piper "faber" pt_BR (texto → fala)
```

O anel manda o áudio do microfone ao backend, que corta os trechos de fala, transcreve, procura o "Jarvis",
entende o pedido (IA ou local), mexe nas tarefas e devolve a resposta, que é falada pelo anel. Uma máquina de
estados (dormindo, ouvindo, pensando, falando, mudo) cuida da conversa. Os lembretes são conferidos a cada 5 s.

### "Servidor", "HTTP", "127.0.0.1": isso é tudo local?

Sim. O Jarvis é um programa só, que por dentro roda em pedaços separados: a **tela** (React) e o **backend**
(NestJS, que guarda as tarefas e cuida da voz). Separar assim impede que a tela trave enquanto ele reconhece ou
gera voz. Para os pedaços conversarem, eles usam HTTP, a mesma "língua" dos sites, mas **dentro do seu computador**:

- `127.0.0.1` quer dizer "este computador". Nenhum outro aparelho, nem da sua rede, consegue acessar.
- A porta muda a cada abertura e é escolhida sozinha; você nunca precisa digitar endereço nenhum.
- A cada abertura o Jarvis cria uma senha (token). Sem ela, até um site aberto no seu navegador é recusado.
- O backend não roda sozinho nem a tela abre no navegador: os dois só funcionam juntos, dentro do app. Por isso
  existe **um comando só** (`npm run dev`) que sobe tudo.

O único acesso à internet é o da IA opcional (OpenRouter), e só com texto.

## Desenvolver

Precisa de Node 22.13 ou mais novo e Git. Tudo é grátis.

```
npm install
npm run dev        # baixa os modelos de voz se faltarem (~175 MB, uma vez) e abre o app com recarga
```

| Comando | Faz |
|---|---|
| `npm run dev` | Baixa os modelos se faltarem e abre o app com recarga automática |
| `npm run modelos` | Só baixa os modelos de voz para `modelos/` |
| `npm run teste` | Testes automáticos (com os modelos, inclui a ida e volta da voz) |
| `npm run e2e` | Conversa de ponta a ponta no Electron, com áudio gerado pela própria voz |
| `npm run tipos` | Confere os tipos do backend, do Electron e da tela |
| `npm run exe` | Gera `executavel/Jarvis Script <versão> instalador.exe` e `... portatil.exe` (já leva os modelos) |
| `npm run icones` | Redesenha os ícones de `icones/` (script em Node, sem programa externo) |

### Configuração do desenvolvimento (`.env`)

Opcional e só para o `npm run dev`; o app instalado ignora esses arquivos e se configura em Ajustes.
Copie o exemplo, tire o `.example` do nome e preencha. Os `.env` nunca vão para o Git.

| Arquivo | Variável | Para quê |
|---|---|---|
| `backend/.env` | `JARVIS_PASTA_DADOS` | Pasta do banco (`jarvis.db`) e dos dados. O exemplo usa `./dados-dev`, longe das suas tarefas reais |
| `backend/.env` | `OPENROUTER_CHAVE` | Chave da IA grátis, usada no lugar da salva em Ajustes (fica só na memória) |
| `backend/.env` | `OPENROUTER_MODELO` | Modelo no lugar do de Ajustes. Só `openrouter/free` ou `*:free`; um pago impede o app de abrir |
| `frontend/.env` | `JARVIS_PORTA_TELA` | Porta do Vite (padrão 5173), se ela estiver ocupada |

O banco não tem endereço, usuário nem senha: é um arquivo SQLite. A tela não tem nada a configurar
sobre o backend: o Electron entrega endereço e token a cada abertura. Mudou o `.env`? Feche e rode
`npm run dev` de novo.

```
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

Pastas: `electron/` (processo principal e preload), `backend/` (NestJS, banco, voz, assistente),
`frontend/` (React/Vite), `shared/` (tipos, datas e interpretador local usados pelos dois lados),
`scripts/`, `icones/`, `build/instalador.nsh` (desinstalador). A especificação completa está em
`JARVIS-SPEC.md` e o andamento em `specs/PROGRESSO.md`.

## O que ainda falta você testar

Tudo foi testado automaticamente (275 testes) e no app de verdade, mas algumas coisas só uma pessoa confere:
ouvir a voz, falar no microfone, reiniciar o Windows. Cada tarefa tem um roteiro no fim do arquivo
`specs/tarefas/NN-*.md`. O essencial, em ordem:

1. **Instalar** o `.exe` e abrir (tarefa 12). Conferir que as telas do instalador estão em português.
2. **Boas-vindas**: liberar o microfone, pular ou colar a chave, ouvir a voz (tarefa 11).
3. **Voz**: o Jarvis fala a saudação e as respostas de forma clara (tarefa 07).
4. **Microfone**: dizer 10 vezes "Jarvis, que horas são?" e ver quantas ele entende (tarefa 08).
5. **Conversa**: "Jarvis, me lembra de ligar pro dentista amanhã às três da tarde" cria a tarefa (tarefa 09).
   O reconhecedor pode errar palavras pequenas ("pro" virou "por" num teste).
6. **Lembrete**: criar um para daqui a 2 minutos, fechar o painel e esperar a notificação com o nome
   "Jarvis Script" (tarefa 04).
7. **IA** (opcional): criar a chave grátis e pedir "reorganiza meu dia, estou cansado" (tarefa 06).
8. **Sem internet**: desligar o Wi-Fi e repetir um pedido; ele deve responder pelo interpretador local.
9. **Reiniciar o Windows**: o anel deve voltar sozinho, só com o widget e a bandeja (tarefa 10).

Se algo falhar, anote a frase dita e o que apareceu na tela: isso basta para corrigir.

## Licenças

Uso pessoal e grátis. Bibliotecas e modelos de voz têm licenças próprias, listadas em [LICENCAS.md](LICENCAS.md).
Antes de qualquer uso comercial: o modelo de reconhecimento da NVIDIA é **só para uso não comercial**, o conversor
de fonemas (espeak-ng) é GPL e o nome "Jarvis" é associado à Marvel.
