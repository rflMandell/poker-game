# Suited Poker — Visão de Produto e Game Design Document (GDD)

> **Documento:** `01-visao-produto-gdd.md`  
> **Produto:** Suited Poker  
> **Plataforma:** iOS & Android (React Native + Expo, TypeScript)  
> **Orientação:** Retrato (*Portrait*) principal com suporte responsivo a Paisagem (*Landscape*)  
> **Modelo:** 100% Single-Player Offline (vs. IA) | 100% Free-to-Play (*Play Money*)

---

## 1. Visão Executiva

O **Suited Poker** é um jogo mobile de **No-Limit Texas Hold'em** single-player e offline, projetado com estética ultra-minimalista em *dark mode* inspirada no app *Offsuit Blackjack*.

### Proposta de Valor
> **"Poker sem ruído, direto ao ponto, 100% gratuito e sem dinheiro real, focado no prazer tátil das cartas e decisões."**

Enquanto a maioria dos aplicativos de poker mobile sobrecarrega o jogador com pop-ups de promoções, mesas poluídas com avatares ruidosos, caça-níqueis embutidos e notificações agressivas de compra de fichas, o **Suited Poker** adota a filosofia oposta: **subtrair tudo o que não serve à mão jogada**.

O resultado é uma experiência silenciosa, tátil e responsiva, pensada para ser aberta em segundos no metrô, em uma pausa curta ou no sofá, permitindo jogar com apenas uma mão no modo Retrato (*Portrait*) contra oponentes de IA escaláveis e sem qualquer pressão financeira.

---

## 2. Análise do Vídeo-Template (*Offsuit Blackjack*) e Adaptação para Poker

A direção visual, ergonômica e estrutural do **Suited Poker** parte de uma análise criteriosa da experiência de *Offsuit Blackjack*, preservando os elementos que geram clareza e satisfação tátil e adaptando com precisão o que é exclusivo do Texas Hold'em.

### 2.1 Matriz de Decisão: Preservar, Adaptar, Remover e Adicionar

| Elemento no *Offsuit Blackjack* | Decisão no **Suited Poker** | Detalhamento da Implementação |
| :--- | :--- | :--- |
| Estética ultra-minimalista *dark mode* e tema padrão `Abyss` | **Preservado integralmente** | Paleta escura OLED-friendly, contraste cirúrgico, tipografia tabular para valores de fichas e blinds, além da família completa de 8 temas canônicos (`Black`, `Abyss`, `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`). |
| HUD superior de 3 elementos | **Preservado integralmente** | Barra superior limpa com 3 pontos de âncora: saldo de fichas (*Bankroll*), acesso ao perfil/progresso e botão contextual de navegação/menu (`Menu` / `House Rules`). |
| Cartas grandes arredondadas com leve inclinação | **Preservado integralmente** | As duas *hole cards* do jogador mantêm proporção generosa, cantos suavemente arredondados, sombra sutil e leve inclinação angular que reforça a sensação de cartas reais na mão. |
| Carrossel de fichas (*Chip Carousel*) | **Preservado e adaptado** | Mantido como gesto tátil assinatura para montar apostas, integrado aos botões de ação rápida e ao controle preciso de *Bet* / *Raise*. |
| *Journey* com *Seasons* e salas escalonadas | **Preservado integralmente** | Estrutura de progressão por salas temáticas de dificuldade e cacife crescentes, conectada a ciclos mensais de *Season*. |
| Menu Hub em grade limpa | **Preservado e simplificado** | Reorganizado para uma grade simétrica **2×4** (8 itens): `Rewards`, `Wheel`, `Faces`, `Backs`, `Themes`, `Chips`, `Membership`, `Settings`. |
| Identidade imediata sem cadastro (`bubbly_cosmos`) | **Preservado integralmente** | Entrada instantânea como convidado com username aleatório no formato `adjetivo_substantivo` (ex.: `bubbly_cosmos`), editável localmente e sincronizável apenas via serviços nativos opcionais. |
| Modal `House Rules` | **Preservado e adaptado** | Acesso direto às regras da mesa diretamente da HUD/configurações, atualizado para cobrir **No-Limit Texas Hold'em** (*Cash Games* e *Tournaments*). |
| Controles de Blackjack (`Hit`, `Stand`, `Double`, `Split`) | **Adaptado para Poker** | Substituídos pela barra de decisão contextual de Hold'em (`Fold`, `Check` / `Call`, `Bet` / `Raise` / `All-In`) com slider de precisão, presets (`Min`, `1/2 Pot`, `Pot`, `All-In`) e carrossel tátil de fichas. |
| Mesa 1v1 (*Player vs. Dealer*) | **Adaptado para 2–6 jogadores** | Mesa configurável de **2 a 6 assentos (`2-max` a `6-max`)**, exibindo oponentes de IA com anéis/badges minimalistas de turno, stack, ação atual (`Fold`, `Check`, `Call`, `Raise`, `All-In`) e marcador de *Dealer* (`D`). |
| `Shop` (Loja de fichas/itens) | **Removido** | Eliminado por decisão de produto: não há venda de fichas nem loja monetizada. |
| `Reels` (Mini-jogo de slot/caça-níquel) | **Removido** | Eliminado para preservar a pureza do poker e evitar mecânicas de azar desconectadas do Texas Hold'em. |
| `Missions & Achievements` | **Adicionado na tela *Journey*** | Integrado à tela *Journey* junto com *Season* e as 6 salas, dando objetivos diários, semanais e marcos de longo prazo. |
| Chat de mesa / Emojis / Auth tradicional | **Explicitamente ausentes** | Sem chat de texto ou emojis na mesa; sem login por e-mail/senha. |

---

## 3. Público-Alvo e Personas

### Persona 1: O Curioso Casual (*"Quero aprender sem perder dinheiro nem passar vergonha"*)
- **Perfil:** 20–38 anos, já viu poker em filmes ou transmissões, conhece o básico das mãos, mas evita apps online por medo de perder fichas rápido, enfrentar jogadores agressivos ou lidar com interfaces confusas.
- **Dor atual:** Apps sociais parecem cassinos barulhentos e cheios de ofertas de pacotes de fichas; mesas online têm cronômetros estressantes e toxicidade.
- **Como o Suited Poker atende:** Começa na sala `Kitchen Table` (`5/10`, IA `Rookie`), sem cronômetro punitivo de servidor, com `House Rules` e guia de mãos (*Hand Rankings*) acessíveis a um toque e zero risco financeiro.

### Persona 2: O Jogador Recreativo em Deslocamento (*"Quero jogar algumas mãos com uma mão só"*)
- **Perfil:** 25–45 anos, joga no transporte público, em filas de espera ou antes de dormir em sessões de 3 a 12 minutos.
- **Dor atual:** A maioria dos apps de poker exige modo paisagem com duas mãos, conexões estáveis e longos carregamentos.
- **Como o Suited Poker atende:** Roda **100% offline**, abre instantaneamente direto na ação e posiciona todos os botões de decisão (`Fold`, `Check` / `Call`, `Raise`) na zona natural do polegar em **Retrato (*Portrait*)**.

### Persona 3 (Secundária): O Purista Minimalista (*"Só quero cartas limpas e IA competente"*)
- **Perfil:** Jogador experiente que aprecia estética limpa, *dark mode* verdadeiro e fluxo rápido sem notificações ou microtransações invasivas.
- **Como o Suited Poker atende:** Permite configurar mesas `2-max` a `6-max`, escalar até `Monte Carlo Private` (IA `Master`) e jogar torneios Sit & Go offline em ritmo ágil.

---

## 4. Pilares de Design

1. **Minimalismo Radical**  
   Cada elemento na tela precisa justificar sua existência. Sem banners piscantes, sem personagens 3D distraentes e sem efeitos sonoros exagerados. O contraste recai sobre o feltro escuro, as duas cartas do jogador, as cinco cartas comunitárias e o pote central.

2. **Ergonomia Retrato + Flexibilidade Paisagem**  
   O jogo é concebido *Portrait-first* para uso confortável com uma única mão: botões primários ancorados na base da tela e HUD no topo. Ao girar o dispositivo para *Landscape* (especialmente em tablets ou preferência horizontal), o layout redistribui os assentos ao redor da mesa elíptica mantendo os controles confortáveis nas extremidades.

3. **Zero Pressão Financeira (100% Play Money)**  
   Não existe compra de fichas nem apostas reais. Se o jogador perder todo o stack em um *all-in* arriscado, mecanismos gratuitos imediatos (bônus diário, recarga periódica e anúncio premiado opt-in) garantem retorno rápido à mesa.

4. **Progressão Clara com IA Escalável**  
   A escada de 6 salas (*Journey*) oferece senso claro de evolução técnica e de bankroll: o jogador evolui de bots previsíveis (`Rookie`) até oponentes que aplicam *c-bet*, blefes balanceados e ajuste de posição (`Master`), apoiado por *Seasons* mensais e `Missions & Achievements`.

5. **Foco Puro no Jogo**  
   Sem chat de texto, sem reações/emojis na mesa, sem *feeds* sociais e sem autenticação obrigatória. O jogador abre o app e toma decisões de poker em segundos.

---

## 5. Arquitetura de Navegação e Experiência na Mesa

```mermaid
flowchart TD
    Launch["App Launch (Instant Guest Profile: bubbly_cosmos)"] --> Home["Table / Quick Play Hub"]
    Home --> ModeSelect["Select Format (Cash Games / Tournaments)"]
    ModeSelect --> SeatSelect["Select Table Size (2-max to 6-max)"]
    SeatSelect --> ActiveTable["Active Poker Table (NL Texas Hold'em Offline)"]
    
    Home --> Journey["Journey Screen"]
    Journey --> Rooms["6 Canonical Rooms (Kitchen Table to Monte Carlo Private)"]
    Journey --> Season["Monthly Season Track (Level 0 to 50+)"]
    Journey --> Missions["Missions & Achievements (Daily / Weekly / Milestones)"]
    
    Home --> MenuHub["Menu Hub (2x4 Grid)"]
    MenuHub --> Rewards["Rewards (Daily Bonus / Free Reload / Watch Ad)"]
    MenuHub --> Wheel["Wheel (Daily Free Spin)"]
    MenuHub --> Faces["Faces (Card Face Styles)"]
    MenuHub --> Backs["Backs (Card Back Designs)"]
    MenuHub --> Themes["Themes (8 Canonical Themes)"]
    MenuHub --> Chips["Chips (Chip Set Styles)"]
    MenuHub --> Membership["Membership (Ad-Free Rewards & VIP Cosmetics)"]
    MenuHub --> Settings["Settings (Audio / Haptics / House Rules / Cloud Sync)"]
    
    Home --> Profile["Player Profile (Basic Stats & Guest Sync)"]
```

### 5.1 Anatomia Visual da Mesa (Orientação Retrato)
- **HUD Superior (3 Elementos):**
  1. **Esquerda:** Pill de saldo atual com ícone de ficha (ex.: `12,450`).
  2. **Centro:** Indicador discreto da sala/modo atual (ex.: `Downtown Cardroom · 100/200`) ou acesso rápido ao *Journey*.
  3. **Direita:** Botões compactos de `Menu` / `Settings` (com acesso rápido a `House Rules` e `Leave Table`).
- **Zona dos Oponentes (1 a 5 assentos no topo/laterais):**  
  Anéis circulares minimalistas com nome do bot, stack abreviado, duas miniaturas de cartas viradas, indicador de *Dealer* (`D`) e badge textual limpo da última ação (`Check`, `Call 200`, `Raise 600`, `Fold`, `All-In`).
- **Centro da Mesa (Board & Pot):**  
  Total do pote (`Pot: 1,400`) em destaque tipográfico limpo acima das até 5 cartas comunitárias (*Flop*, *Turn*, *River*), com animação suave de entrega e destaque sutil da melhor mão formada no *Showdown*.
- **Zona do Jogador (*Hero*):**  
  Duas cartas grandes arredondadas com leve inclinação sobre o stack do jogador e barra de força da mão opcional discreta (apenas indicador textual do ranking atual formado, como `Two Pair`, sem probabilidades/HUD complexo).
- **Barra de Controle Inferior (Zona do Polegar):**  
  - Estado passivo (fora do turno): opção discreta de *auto-action* ou ritmo rápido (*Fast Forward* após `Fold`).
  - Estado de decisão: botões táteis `Fold`, `Check` ou `Call [X]`, e `Bet` / `Raise` que expande o **Carrossel de Fichas / Slider** com atalhos (`Min`, `1/2 Pot`, `Pot`, `All-In`).

---

## 6. Escopo Detalhado: MVP vs. Futuro (`Coming soon!`) vs. Excluído

### 6.1 Incluído no MVP (Lançamento v1.0)
- **Variante de Jogo:** Exclusivamente **No-Limit Texas Hold'em** (regras tradicionais).
- **Formatos:**
  - `Cash Games`: entrada livre entre Min e Max Buy-in da sala, rebuy/top-up instantâneo dentro do bankroll, saída a qualquer momento entre mãos.
  - `Tournaments` (Sit & Go offline): torneios rápidos de mesa única (`2-max` a `6-max`) com níveis de blinds progressivos e premiação automática por colocação.
- **Configuração de Mesa:** Seletor explícito de **2 a 6 jogadores (`2-max` a `6-max`)** antes de sentar.
- **Oponentes Offline (IA):** Motor local determinístico/estocástico com **6 níveis de dificuldade** pareados às 6 salas.
- **Progressão (`Journey`):**
  - 6 salas canônicas desbloqueáveis.
  - *Seasons* mensais com progressão de XP (`Level 0` a `Level 50+`).
  - `Missions & Achievements` (Missões Diárias, Semanais e Conquistas permanentes).
- **Menu Hub (Grade 2×4):**
  - `Rewards`: Bônus Diário, Recarga Gratuita Periódica e *Watch Ad for Chips* (opt-in).
  - `Wheel`: Roleta diária gratuita (+ giro extra opt-in por anúncio).
  - `Faces`: Estilos visuais da face das cartas (clássico minimalista, alto contraste, 4-color deck opcional etc.).
  - `Backs`: Versos das cartas desbloqueáveis.
  - `Themes`: Os 8 temas canônicos — `Black`, `Abyss` (padrão), `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`.
  - `Chips`: Conjuntos visuais de fichas para o carrossel e mesa.
  - `Membership`: Assinatura opcional que remove anúncios dos *Rewarded Ads* (coleta direta), dá `+25% XP` e libera cosméticos VIP — sem venda direta de fichas.
  - `Settings`: Som, vibração tátil (*Haptics*), velocidade de animação, exibição de ranking da mão atual, `House Rules` e vinculação opcional de nuvem.
- **Perfil & Métricas Básicas:**
  - Username gerado estilo `bubbly_cosmos` (editável pelo usuário).
  - Apenas 6 métricas essenciais: `Hands Played`, `Wins`, `Biggest Pot`, `Best Hand`, `Tournaments Won`, `Best Streak`.
- **Persistência e Sync Opcional:**
  - Armazenamento local offline-first.
  - Vinculação opcional via **Apple Game Center / iCloud** (iOS) e **Google Play Games Services** (Android) para sincronização de progresso e cosméticos entre aparelhos.

### 6.2 Fora do Escopo do MVP — Sinalizados com Badge `"Coming soon!"`
Os itens abaixo aparecerão nos seletores de formato/variante como cartões bloqueados com o badge **`"Coming soon!"`**, comunicando evolução futura do produto sem gerar telas quebradas:

| Item | Categoria na UI | Descrição para o Roadmap Pós-MVP |
| :--- | :--- | :--- |
| **Omaha (PLO)** | Seletor de Variante | Pot-Limit Omaha com 4 hole cards e regra obrigatória de usar 2 cartas da mão + 3 do board. |
| **Short Deck** | Seletor de Variante | 6+ Hold'em com baralho reduzido (36 cartas) e hierarquia ajustada (Flush > Full House). |
| **Spin & Go** | Seletor de Torneio | Sit & Go hiper-turbo de 3 jogadores com multiplicador aleatório do prêmio antes da primeira mão. |
| **Private Tables** | Modo de Jogo | Criação de mesas personalizadas com regras próprias e convite futuro entre amigos. |
| **Online Multiplayer** | Modo de Jogo | Mesas PvP em tempo real com matchmaking por sala mantendo a estética minimalista sem chat. |

### 6.3 Explicitamente Excluído por Decisão de Produto
Para proteger a identidade do **Suited Poker**, os recursos a seguir **não** serão implementados nem no MVP nem como promessa de interface:
- **Dinheiro real ou apostas com valor monetário:** Proibido em qualquer fluxo (incluindo *cash-out*, prêmios físicos ou criptoativos).
- **`Shop` de compra de fichas:** Não existe loja para comprar pacotes de fichas com dinheiro real.
- **`Reels` / Slots / Mini-games de cassino:** Removido por completo para manter o foco exclusivo em poker.
- **Chat de texto ou reações por emoji na mesa:** Zero interação verbal ou emotes entre assentos.
- **Autenticação tradicional:** Sem telas de cadastro com e-mail, senha, confirmação de conta ou login por redes sociais.
- **Estatísticas avançadas de tracker:** Sem `VPIP`, `PFR`, `3-Bet %`, `AF`, gráficos de EV ou HUD sobreposto aos oponentes.

---

## 7. As 6 Salas Canônicas (*Journey*) e Escala de IA

As salas representam a jornada principal do jogador dentro da tela *Journey*. Cada degrau aumenta os *blinds*, o *Min Buy-in* e a sofisticação estratégica dos bots.

| # | Nome da Sala (UI) | Blinds (`SB/BB`) | Min Buy-in | IA (Dificuldade) | Comportamento Resumido da IA |
| :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `Kitchen Table` | `5/10` | `200` | `Rookie` | Passiva e previsível; joga muitas mãos até o showdown e raramente blefa. Ideal para aprendizado. |
| 2 | `Neighborhood Game` | `25/50` | `1,000` | `Casual` | Começa a valorizar posição e força básica de pares/draws, mas ainda paga caro com mãos médias. |
| 3 | `Downtown Cardroom` | `100/200` | `5,000` | `Regular` | Range pré-flop mais disciplinado, faz *continuation bets* frequentes e respeita aumentos fortes. |
| 4 | `Velvet Lounge` | `500/1,000` | `25,000` | `Shark` | Agressiva em posição, executa semi-blefes com *flush/straight draws* e pressiona stacks curtos. |
| 5 | `High Roller Suite` | `2,500/5,000` | `150,000` | `Pro` | Balanceia apostas por valor e blefe, adapta *sizing* ao tamanho do pote e lê texturas de board. |
| 6 | `Monte Carlo Private` | `25,000/50,000` | `1,500,000` | `Master` | Tomada de decisão próxima ao ótimo (GTO-inspired + exploratória), 3-bets polarizadas e leitura de range. |

---

## 8. Regras do Jogo (`House Rules` — No-Limit Texas Hold'em)

O modal `House Rules`, acessível diretamente das configurações ou da mesa, apresenta de forma clara as regras oficiais aplicadas no MVP:

1. **Baralho e Distribuição:** Baralho padrão de 52 cartas. Cada jogador recebe 2 cartas fechadas (*Hole Cards*); até 5 cartas comunitárias (*Flop* = 3, *Turn* = 1, *River* = 1) são abertas no centro.
2. **Posição e Blinds:** O botão de *Dealer* (`D`) gira no sentido horário após cada mão. Em mesas de 3 a 6 jogadores, o jogador à esquerda do `D` posta o *Small Blind* (`SB`) e o seguinte posta o *Big Blind* (`BB`). Em mesas **2-max (Heads-Up)**, o próprio `D` posta o `SB` e age primeiro no pré-flop e por último nas rodadas pós-flop.
3. **Apostas Sem Limite (*No-Limit*):**
   - Abertura mínima = `1 BB`.
   - Aumento mínimo (*Min-Raise*) = valor do maior incremento anterior na rodada atual.
   - Jogadores podem apostar até todas as suas fichas (*All-In*) a qualquer momento no seu turno.
4. **Side Pots (Potes Paralelos):** Quando um ou mais jogadores vão *All-In* com stacks menores que os demais, o motor cria automaticamente o *Main Pot* e os respectivos *Side Pots*, exibidos de forma limpa no centro da mesa.
5. **Showdown e Empates:** Vence a melhor combinação de 5 cartas dentre as 7 disponíveis (2 fechadas + 5 comunitárias). Em caso de empate exato, o pote é dividido igualmente (*Split Pot*), com eventual ficha ímpar atribuída ao primeiro jogador à esquerda do `D`.
6. **Torneios (`Tournaments` — Sit & Go):** Todos iniciam com o mesmo *Starting Stack* (ex.: `1,500` ou `3,000` fichas, conforme velocidade). Os blinds sobem a cada *N* mãos ou minutos de jogo ativo até restar apenas 1 vencedor.
