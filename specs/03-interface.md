# Interface

> Cópia literal da seção 6 do JARVIS-SPEC.md. Em caso de conflito, vale o JARVIS-SPEC.md.

## 6. Interface

**Ideia:** a agenda de um mordomo, sóbria e quente. **Não** imite a interface dos filmes: nada de HUD azul, reator, círculos de ficção científica ou logotipos. O projeto deve ter identidade própria.

- **Cores:** verde-garrafa profundo no fundo (`#14201F`), superfície `#1B2A28`, linhas `#2C3F3C`, texto `#E8EFE9`, texto secundário `#93A8A1`, latão como cor de voz e ação (`#F2B65A`), coral só para atraso (`#EF7B5A`).
- **Letra:** Instrument Sans (`@fontsource-variable/instrument-sans`), embutida no app. Horários em destaque com algarismos tabulares.
- **Elemento marcante:** o anel de voz em latão, que reage ao volume real do microfone e da fala. Todo o resto fica quieto.
- Sem rótulos em maiúsculas, sem gradiente decorativo, sem animação de entrada. Respeite `prefers-reduced-motion`. Foco de teclado visível e uso completo pelo teclado.

**Widget** (sem moldura, transparente, sempre no topo, fora da barra de tarefas)

- Em repouso: só o anel, cerca de 96 px. Em conversa: abre um balão com o que foi entendido e a resposta.
- Clique: falar. Clique duplo: abrir o painel. Botão direito: menu. Arrastável; lembra a posição e volta para a tela se o monitor sumir.
- Cada estado tem aparência distinta **e** texto para leitor de tela.

**Painel** (1080 × 720, redimensionável)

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

- Fechar o painel não encerra o app; ele continua na bandeja.
- Telas vazias dizem o que fazer: "Nada marcado. Diga: Jarvis, me lembra de…".
- Erros dizem o problema e a solução: "O Windows bloqueou o microfone. Abra Configurações, Privacidade, Microfone e permita aplicativos da área de trabalho."

**Ajustes:** chave da OpenRouter (com botão Testar e passo a passo), usar IA, modelo, pedidos usados hoje (de 50), modo de escuta (*sempre atento* ou *só pelo atalho*), microfone, voz ligada, velocidade, tratamento, saudação ao abrir, atalho, iniciar com o Windows, limpar conversa.
