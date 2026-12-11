# 05 — Fluxos, Telas e Wireframes (`Suited Poker`)

> **Documento de Arquitetura de Informação, Navegação e Wireframes**  
> **Produto:** `Suited Poker` (iOS & Android via React Native + Expo + TypeScript)  
> **Orientação Primária:** Retrato (*Portrait*, 1 mão) | **Secundária:** Paisagem (*Landscape*, 2 zonas)  
> **Idioma da UI:** Inglês (`EN-US`) | **Idioma da Documentação:** Português do Brasil (`PT-BR`)

---

## 1. Mapa de Navegação Completo

O app adota uma arquitetura **Table-First** (inspirada no *Offsuit Blackjack*): após o `Splash Screen` rápido (`~800ms`), o jogador cai diretamente na mesa (`Home / Table`), eliminando lobbies burocráticos ou telas iniciais cheias de banners. Toda a navegação secundária parte dos dois botões do HUD superior: o **Anel de Nível** (esquerda → `Journey`) e o **Botão `2×2`** (direita → `Menu Hub`).

> **Nota de Escopo:** Não existe `Shop` nem `Reels` em nenhuma rota do app. Não há fluxo de login/cadastro tradicional; o usuário entra imediatamente como convidado com username gerado (ex: `bubbly_cosmos`) e sincronização opcional via **Apple Game Center / iCloud** ou **Google Play Games Services**.

```mermaid
flowchart TD
    Splash["Splash Screen (Suited Poker)"] -->|"Init Local State & Theme"| HomeTable["Home / Poker Table (Active or Idle)"]

    HomeTable -->|"Tap Center Room Pill / Deal"| TableSetup["Table Setup Modal (Cash Game / Tournament, 2-6 Players)"]
    TableSetup -->|"Tap Deal In"| ActiveHand["Poker Table (Active Hand)"]
    ActiveHand -->|"Stack = 0 (Cash)"| BankruptcyModal["Bankruptcy / Reload Modal (Free Reload / Daily / Rewarded Ad)"]
    ActiveHand -->|"Tournament End"| TourneyResult["Tournament Podium Modal (Play Again / Leave)"]
    BankruptcyModal -->|"Claim Free Chips"| ActiveHand
    BankruptcyModal -->|"Change Room"| JourneyScreen

    HomeTable -->|"Tap Top-Left XP Ring"| JourneyScreen["Journey Screen"]
    JourneyScreen -->|"Tab: Rooms"| RoomsList["6 Canonical Rooms + More Games (Coming soon!)"]
    JourneyScreen -->|"Tab: Missions & Achievements"| MissionsTab["Missions & Achievements"]
    JourneyScreen -->|"Select Unlocked Room"| TableSetup
    JourneyScreen -->|"Tap Profile Chip/Header"| ProfileModal

    HomeTable -->|"Tap Top-Right 2x2 Button"| MenuHub["Menu Hub Modal (2x4 Grid)"]

    MenuHub -->|"Tile 1"| RewardsModal["Rewards Modal (Daily Bonus + Free Reload + Rewarded Ad)"]
    MenuHub -->|"Tile 2"| WheelModal["Wheel Modal (Daily Free Spin + Ad Spin)"]
    MenuHub -->|"Tile 3"| FacesScreen["Customization: Faces (4 Styles)"]
    MenuHub -->|"Tile 4"| BacksScreen["Customization: Backs (6 Styles)"]
    MenuHub -->|"Tile 5"| ThemesScreen["Customization: Themes (8 Canonical Palettes)"]
    MenuHub -->|"Tile 6"| ChipsScreen["Customization: Chips (4 Styles)"]
    MenuHub -->|"Tile 7"| MembershipModal["Membership Modal (Suited Plus — Cosmetic & QoL Perks)"]
    MenuHub -->|"Tile 8"| SettingsScreen["Settings Screen"]

    SettingsScreen -->|"Row: Profile & Stats"| ProfileModal["Profile & Basic Stats Modal"]
    SettingsScreen -->|"Row: Account Sync"| CloudSync["Game Center / iCloud / Play Games Sync"]
    SettingsScreen -->|"Row: Help / House Rules"| HouseRules["House Rules & Hand Rankings"]
    SettingsScreen -->|"Row: About"| AboutScreen["About / Privacy / Credits"]
```

---

## 2. Fluxo Detalhado do Loop Principal de Partida

O loop de jogo opera 100% offline com um motor determinístico de **No-Limit Texas Hold'em** em TypeScript e agentes de IA locais (`Rookie` até `Master`).

### 2.1 Diagrama de Fluxo da Partida

```mermaid
flowchart TD
    Start["1. Escolher Sala no Journey ou Atalho na Mesa"] --> Format{"2. Escolher Formato e Assentos"}
    Format -->|"Cash Game (2-6 Players)"| BuyIn["Definir Buy-in (Min a Max da Sala)"]
    Format -->|"Tournament Sit & Go (2-6 Players)"| EntryFee["Pagar Buy-in Fixo e Entrar no Torneio"]

    BuyIn --> SeatTable["3. Sentar na Mesa (Bots Assumem Demais Assentos)"]
    EntryFee --> SeatTable

    SeatTable --> PostBlinds["4. Mover Dealer Button e Postar SB / BB"]
    PostBlinds --> DealCards["5. Distribuir 2 Hole Cards (Animacao Spring)"]
    DealCards --> BettingLoop["6. Rodada de Apostas: Preflop -> Flop -> Turn -> River"]

    BettingLoop -->|"Hero Turn"| HeroDecision["Carrossel / Slider de Aposta + Fold / Check-Call / Raise"]
    BettingLoop -->|"Bot Turn"| BotAI["IA Offline Calcula Acao (Delay 450ms-1100ms)"]
    HeroDecision --> CheckRoundEnd{"Todos Igualaram ou 1 Jogador Restante?"}
    BotAI --> CheckRoundEnd

    CheckRoundEnd -->|"Nao"| BettingLoop
    CheckRoundEnd -->|"Sim (1 Jogador)"| AwardFoldPot["Entrega Pote sem Showdown"]
    CheckRoundEnd -->|"Sim (River ou All-In)"| Showdown["7. Showdown: Revela Cartas e Destaca Melhor Mao"]

    Showdown --> UpdateStats["8. Atualiza Bankroll, XP, Missoes e Stats Basicas"]
    AwardFoldPot --> UpdateStats

    UpdateStats --> ModeCheck{"Formato da Mesa?"}
    ModeCheck -->|"Cash Game"| HeroBroke{"Stack do Hero = 0?"}
    HeroBroke -->|"Sim"| ReloadSheet["Exibe Bankruptcy / Reload Modal (Free Reload / Ad)"]
    HeroBroke -->|"Nao"| RebuyBots["Bots Zerados Fazem Rebuy Silencioso"]
    RebuyBots --> PostBlinds
    ReloadSheet -->|"Recarregado"| PostBlinds

    ModeCheck -->|"Tournament"| TourneyEnd{"Hero Eliminado ou Campeao?"}
    TourneyEnd -->|"Nao (Sobe Blinds no Timer)"| PostBlinds
    TourneyEnd -->|"Sim"| Podium["Exibe Tournament Podium Modal + Premiacao"]
```

### 2.2 Regras Operacionais do Loop

1. **Seleção de Sala e Formato (`Table Setup`)**:
   - O jogador escolhe uma das **6 salas canônicas** (conforme desbloqueio de bankroll/nível ou escolha direta em salas já liberadas):
     - `Kitchen Table` (`5/10`, Min `200`, IA `Rookie`)
     - `Neighborhood Game` (`25/50`, Min `1,000`, IA `Casual`)
     - `Downtown Cardroom` (`100/200`, Min `5,000`, IA `Regular`)
     - `Velvet Lounge` (`500/1,000`, Min `25,000`, IA `Shark`)
     - `High Roller Suite` (`2,500/5,000`, Min `150,000`, IA `Pro`)
     - `Monte Carlo Private` (`25,000/50,000`, Min `1,500,000`, IA `Master`)
   - Seleciona o modo: **`Cash Game`** (entra e sai quando quiser, mantém saldo restante) ou **`Tournament`** (Sit & Go offline de mesa única, blinds sobem a cada X mãos/minutos, premiação para 1º e 2º lugares em mesas 4–6 max, ou *Winner-Take-All* em 2–3 max).
   - Seleciona quantidade de assentos: **`2` a `6 Players`** (`Heads-Up` até `6-max`).
2. **Rodadas de Aposta e Slider Rápido**:
   - No turno do `Hero`, o carrossel de presets (`Min`, `1/2 Pot`, `Pot`, `All-In`) e o slider horizontal surgem suavemente acima dos 3 botões principais.
   - Enquanto os bots agem, o jogador pode ligar pré-ações (`Check / Fold`, `Check`, `Call Any`) ou ajustar a velocidade dos bots em `Settings` (`Normal`, `Fast`, `Instant`).
3. **Showdown e Transição Limpa**:
   - Ao final da mão, a melhor combinação de 5 cartas brilha sutilmente e um banner limpo exibe o nome da mão (ex: `"Flush — Ace High"`).
   - As fichas deslizam para o vencedor; após `1,600ms` (ou toque para avançar mais rápido), a próxima mão inicia automaticamente.
4. **Bankruptcy / Reload (100% Free-to-Play)**:
   - Se o bankroll do jogador cair abaixo do `Min Buy-in` da menor sala (`200`), o modal `Bankruptcy / Reload` oferece:
     - **`Free Reload`** (recarga gratuita periódica imediata até o piso de segurança, ex: `1,000` fichas, com cooldown curto);
     - **`Daily Bonus`** (se disponível no dia);
     - **`Watch Ad (+1,500)`** (*Rewarded Ad* opcional).
   - Nunca há redirecionamento para compra com dinheiro real.

---

## 3. Wireframes ASCII Detalhados — Modo Retrato (Principal, 1 Mão)

> Convenção visual dos wireframes: área útil padrão de smartphone em Retrato (`390×844pt`), com bordas arredondadas (`cardRadius: 16px`, `modalRadius: 24px`, `buttonRadius: 9999px`) e fundo escuro contínuo (`Abyss #0E131B`).

### 3.1 `Splash Screen`

```text
+------------------------------------------+
|                                          |
|                                          |
|                                          |
|                                          |
|                                          |
|                  .----.                  |
|                 /  /\  \                 |
|                |  (♠ )  |                |
|                 \  \/  /                 |
|                  '----'                  |
|                                          |
|               Suited Poker               |
|           NO-LIMIT TEXAS HOLD'EM         |
|                                          |
|                                          |
|                                          |
|                                          |
|                  v1.0.0                  |
+------------------------------------------+
```

- **Detalhes**: Logo minimalista unindo coroa/naipe de espadas (`♠`) em `textPrimary` sobre `bgPrimary`. Sem barra de progresso pesada; apenas fade-in suave de `250ms` enquanto o estado local (`AsyncStorage` / `MMKV`) carrega tema e bankroll.

---

### 3.2 `Table Setup / Lobby Modal`

Aberto como *Bottom Sheet* (`modalRadius: 24px`) sobre a mesa escurecida ao trocar de sala ou iniciar nova partida.

```text
+------------------------------------------+
|  (12)        [o 24,500 ]          [::]   |  <- Top HUD escurecido ao fundo
|                                          |
|   ====================================   |
|  /               ------               \  |  <- Handle de arraste (swipe down)
|  |  Neighborhood Game        [Close]  |  |
|  |  Blinds 25 / 50  •  AI: Casual     |  |
|  |                                    |  |
|  |  FORMAT                            |  |
|  |  +--------------+ +--------------+ |  |
|  |  | (●) Cash Game| | ( ) Tournament| |  |
|  |  | Play & leave | | Sit & Go     | |  |
|  |  +--------------+ +--------------+ |  |
|  |                                    |  |
|  |  TABLE SIZE             5 Players  |  |
|  |  (2)-----(3)-----(4)-----(●)---(6) |  |
|  |                                    |  |
|  |  BUY-IN                   2,500    |  |
|  |  [Min 1,000] [2,500] [Max 5,000]   |  |
|  |  o================●--------------o |  |
|  |                                    |  |
|  |  +------------------------------+  |  |
|  |  |           Deal In            |  |  |  <- Botao pilula (accentPrimary)
|  |  +------------------------------+  |  |
|  \____________________________________/  |
+------------------------------------------+
```

---

### 3.3 `Poker Table — Active Turn` (6-Max, Turno do Hero)

Layout fiel à clareza espacial do *Offsuit Blackjack*, com oponentes organizados em arco limpo no terço superior, cartas comunitárias no centro, cartas do `Hero` inclinadas (`-3deg`/`+3deg`) na base e controles de polegar ancorados abaixo.

```text
+------------------------------------------+
|  (12)        [o 24,500 ]          [::•]  |  <- HUD: XP Ring | Saldo | Menu 2x2 (badge •)
|     Neighborhood Game  •  25 / 50        |
|                                          |
|          ( MK ) [//][//]   ( LN ) [//][//]
|           4,200   [D]       1,850        |  <- Bots superiores com anel de turno
|         [Call 100]         [Fold]        |
|                                          |
|  ( AJ ) [//][//]           ( RV ) [//][//]
|   6,100                     3,400        |  <- Bots laterais superiores
|  [Raise 100]               [Check]       |
|                                          |
|                Pot: 350                  |  <- Pote central + pilhas de fichas
|                (o) (o)                   |
|                                          |
|    +----+ +----+ +----+ +----+ +----+    |
|    |K   | |7   | |2   | |////| |////|    |  <- Flop revelado + Turn/River cobertos
|    |♠   | |♥   | |♣   | |////| |////|    |
|    |  ♠ | |  ♥ | |  ♣ | |////| |////|    |
|    +----+ +----+ +----+ +----+ +----+    |
|                                          |
|                 ( SB )                   |  <- Botao de posicao do Hero + mao atual
|           +------+  +------+             |
|          / A    /   \ K    \             |  <- Cartas Hero grandes (-3deg / +3deg)
|         / ♠    /     \ ♥    \            |
|        /   ♠  /       \   ♥  \           |
|       +------+         +------+          |
|         You: 2,400  •  Top Pair          |
|                                          |
|  [ Min ]  [1/2 Pot]  [ Pot ]  [ All-In ] |  <- Carrossel rapido de presets
|  o-------------●----------------------o  |  <- Slider fino (Raise to 250)
|                                          |
|   (  Fold  )   ( Call 100 )  (Raise 250) |  <- 3 botoes ergonomicos de polegar
+------------------------------------------+
```

---

### 3.4 `Poker Table — Showdown & Win`

No momento do *Showdown*, os controles de aposta recuam com fade suave (`180ms`), dando lugar a um resumo limpo do vencedor e ao botão opcional `Next Hand` (caso o jogador queira pular a pausa de `1.6s`).

```text
+------------------------------------------+
|  (12)        [o 25,650 ↑]         [::•]  |  <- Saldo anima contagem rolante (+1,150)
|     Neighborhood Game  •  25 / 50        |
|                                          |
|          ( MK ) [A♦][K♣]   ( LN ) [  ][  ]
|           3,050             1,850        |  <- Bot perdedor revela cartas no Showdown
|         [Two Pair]         [Folded]      |
|                                          |
|  ( AJ ) [  ][  ]           ( RV ) [  ][  ]
|   6,100                     3,400        |
|  [Folded]                  [Folded]      |
|                                          |
|            Won +1,150  •  Flush          |  <- Badge de vitoria (accentSuccess)
|                (o) -> -> v               |
|                                          |
|    +----+ +----+ +----+ +----+ +----+    |
|    |Q♠  | |9♠  | |4♠  | |J♥  | |2♣  |    |  <- Cartas fora da mao: opacity 0.45
|    | ♠  | | ♠  | | ♠  | | ♥  | | ♣  |    |
|    +----+ +----+ +----+ +----+ +----+    |
|                                          |
|           +------+  +------+             |
|          / A    /   \ 8    \             |  <- Hero Flush (Ace High) em destaque
|         / ♠    /     \ ♠    \            |
|        /   ♠  /       \   ♠  \           |
|       +------+         +------+          |
|         You: 3,550  •  Flush             |
|                                          |
|                                          |
|            +----------------+            |
|            |   Next Hand    |            |  <- Avanco imediato (ou auto em 1.6s)
|            +----------------+            |
+------------------------------------------+
```

---

### 3.5 `Journey Screen`

Acessada pelo anel de XP/Nível no topo esquerdo. Centraliza a **Season atual**, **`Missions & Achievements`**, as **6 salas canônicas** e a prévia **`More games`** com badges `"Coming soon!"`.

```text
+------------------------------------------+
|  [< Back]       Journey       [Profile]  |
|                                          |
|  +------------------------------------+  |
|  | SEASON 1  •  18d 14h left          |  |
|  | Level 12          1,420 / 2,000 XP |  |
|  | [=======================---------] |  |
|  +------------------------------------+  |
|                                          |
|  [ Rooms ]    [ Missions & Achievements ]|  <- Segmented control limpo
|  --------------------------------------  |
|                                          |
|  TABLES                                  |
|  +------------------------------------+  |
|  | 1. Kitchen Table          [Play >] |  |
|  |    Blinds 5/10 • Min 200 • Rookie  |  |
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | 2. Neighborhood Game    [Active •] |  |
|  |    Blinds 25/50 • Min 1,000 •Casual|  |
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | 3. Downtown Cardroom      [Play >] |  |
|  |    Blinds 100/200 • Min 5K •Regular|  |
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | 4. Velvet Lounge         [Locked]  |  |
|  |    Blinds 500/1K • Min 25K • Shark |  |
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | 5. High Roller Suite     [Locked]  |  |
|  |    Blinds 2.5K/5K • Min 150K • Pro |  |
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | 6. Monte Carlo Private   [Locked]  |  |
|  |    Blinds 25K/50K • Min 1.5M•Master|  |
|  +------------------------------------+  |
|                                          |
|  MORE GAMES                              |
|  +-----------------+ +-----------------+ |
|  | Omaha (PLO)     | | Short Deck      | |
|  | [Coming soon!]  | | [Coming soon!]  | |
|  +-----------------+ +-----------------+ |
|  +-----------------+ +-----------------+ |
|  | Spin & Go       | | Private Tables  | |
|  | [Coming soon!]  | | [Coming soon!]  | |
|  +-----------------+ +-----------------+ |
|  +-------------------------------------+ |
|  | Online Multiplayer   [Coming soon!] | |
|  +-------------------------------------+ |
+------------------------------------------+
```

> **Aba `Missions & Achievements` (dentro de `Journey`)**: Exibe 3 missões diárias (`Daily Missions` — ex: *"Win 5 hands with a Pair or better"*, `+250 XP`), 2 missões semanais (`Weekly Missions`) e grade de conquistas (`Achievements` — ex: *"First Royal Flush"*, *"Win a 6-Max Tournament"*), com botão `[Claim]` direto em `accentPrimary`.

---

### 3.6 `Menu Hub Modal` (Grade Exata `2×4`)

Aberto ao tocar no botão pontilhado `2×2` no canto superior direito. **Grade rigorosamente simétrica 2 colunas × 4 linhas (8 itens), sem `Shop` e sem `Reels`**.

```text
+------------------------------------------+
|                                          |
|   ====================================   |
|  /               ------               \  |
|  |  Menu                     [Close]  |  |
|  |                                    |  |
|  |  +--------------+ +--------------+ |  |
|  |  |   (Gift) •   | |   (Wheel)    | |  |
|  |  |   Rewards    | |    Wheel     | |  |
|  |  +--------------+ +--------------+ |  |
|  |                                    |  |
|  |  +--------------+ +--------------+ |  |
|  |  |   [A♠]       | |   [///]      | |  |
|  |  |   Faces      | |   Backs      | |  |
|  |  +--------------+ +--------------+ |  |
|  |                                    |  |
|  |  +--------------+ +--------------+ |  |
|  |  |   (Palette)  | |   (Chips)    | |  |
|  |  |   Themes     | |   Chips      | |  |
|  |  +--------------+ +--------------+ |  |
|  |                                    |  |
|  |  +--------------+ +--------------+ |  |
|  |  |   (Crown)    | |   (Gear)     | |  |
|  |  |  Membership  | |  Settings    | |  |
|  |  +--------------+ +--------------+ |  |
|  \____________________________________/  |
+------------------------------------------+
```

---

### 3.7 `Customization Sub-screens` (`Faces`, `Backs`, `Themes`, `Chips`)

As 4 telas compartilham o mesmo layout unificado: **Preview ao vivo** no topo (`40%`) mostrando exatamente como o elemento aparece sobre o tema ativo + **Grade de seleção** embaixo (`60%`) indicando `Equipped`, `Unlocked` ou requisito de desbloqueio por `Level` / `Achievement` / `Membership`.

```text
+------------------------------------------+
|  [< Menu]       Themes                   |
|                                          |
|  +------------------------------------+  |
|  |  LIVE PREVIEW                      |  |
|  |       +----+   +----+              |  |
|  |       | A  |   | K  |   (o) 500    |  |
|  |       | ♠  |   | ♥  |              |  |
|  |       +----+   +----+              |  |
|  |             Abyss (Active)         |  |
|  +------------------------------------+  |
|                                          |
|  PALETTES (8)                            |
|  +-----------------+ +-----------------+ |
|  | [■] Black       | | [■] Abyss    ✓  | |
|  | OLED Pure       | | Default         | |
|  +-----------------+ +-----------------+ |
|  +-----------------+ +-----------------+ |
|  | [■] Horizon     | | [■] Twilight    | |
|  | Cool Blue       | | Soft Violet     | |
|  +-----------------+ +-----------------+ |
|  +-----------------+ +-----------------+ |
|  | [■] Ember       | | [■] Smolder     | |
|  | Warm Terracotta | | Dark Moss       | |
|  +-----------------+ +-----------------+ |
|  +-----------------+ +-----------------+ |
|  | [■] Haze        | | [■] Smoke       | |
|  | Misty Slate     | | Neutral Graphite| |
|  +-----------------+ +-----------------+ |
+------------------------------------------+
```

---

### 3.8 `Profile & Basic Stats Modal`

Exibe apenas identidade leve (username gerado estilo `bubbly_cosmos`, editável localmente, + avatar geométrico) e **exclusivamente métricas básicas** — sem gráficos de VPIP/PFR/AF ou estatísticas avançadas de HUD de poker profissional.

```text
+------------------------------------------+
|   ====================================   |
|  /               ------               \  |
|  |  Profile                  [Close]  |  |
|  |                                    |  |
|  |    (  BC  )   bubbly_cosmos  [Edit]|  |
|  |               Level 12 • Casual    |  |
|  |                                    |  |
|  |  STATS                             |  |
|  |  +---------------+ +-------------+ |  |
|  |  | Hands Played  | | Hands Won   | |  |
|  |  | 1,284         | | 312         | |  |
|  |  +---------------+ +-------------+ |  |
|  |  +---------------+ +-------------+ |  |
|  |  | Win Rate      | | Biggest Pot | |  |
|  |  | 24.3%         | | 48,500      | |  |
|  |  +---------------+ +-------------+ |  |
|  |  +---------------+ +-------------+ |  |
|  |  | Best Hand     | | Tourneys Won| |  |
|  |  | Straight Flush| | 7           | |  |
|  |  +---------------+ +-------------+ |  |
|  |  +-------------------------------+ |  |
|  |  | Current Streak      3 Wins    | |  |
|  |  +-------------------------------+ |  |
|  \____________________________________/  |
+------------------------------------------+
```

---

### 3.9 `Settings Screen`

Sem opções de logout/troca de senha/e-mail. A seção `Account` oferece apenas sincronização nativa silenciosa da plataforma (`Game Center / iCloud` no iOS; `Google Play Games` no Android).

```text
+------------------------------------------+
|  [< Menu]      Settings                  |
|                                          |
|  ACCOUNT                                 |
|  +------------------------------------+  |
|  | Username            bubbly_cosmos >|  |
|  | Cloud Sync (iCloud / Play Games) > |  |
|  |   Status: Synced                   |  |
|  +------------------------------------+  |
|                                          |
|  GAMEPLAY                                |
|  +------------------------------------+  |
|  | Sound Effects               [ ON ] |  |
|  | Haptics                     [ ON ] |  |
|  | 4-Color Deck                [OFF ] |  |
|  | Bot Speed              Normal    > |  |
|  | Default Table Size     6-Max     > |  |
|  +------------------------------------+  |
|                                          |
|  SUPPORT & INFO                          |
|  +------------------------------------+  |
|  | Help / House Rules               > |  |
|  | Hand Rankings                    > |  |
|  | Restore Purchases (Membership)   > |  |
|  | About / Privacy / Credits        > |  |
|  +------------------------------------+  |
|                                          |
|            Suited Poker v1.0.0           |
+------------------------------------------+
```

---

## 4. Wireframe ASCII — Modo Paisagem (Landscape Responsivo)

Ao rotacionar o dispositivo para **Paisagem (Landscape)** (`844×390pt`), o layout reorganiza-se em **2 zonas ergonômicas** sem encolher as cartas nem sobrepor controles ao feltro:
- **Zona Esquerda (`~68%`)**: Mesa horizontal limpa com os oponentes distribuídos em arco lateral/superior, cartas comunitárias centralizadas e as 2 cartas do `Hero` em destaque na parte inferior central.
- **Zona Direita (`~32%`)**: Painel lateral fixo ancorado ao alcance do polegar direito, contendo o HUD condensado no topo, os presets rápidos (`Min`, `1/2`, `Pot`, `All-In`), o slider de aposta e os 3 botões principais empilhados/organizados para toque confortável.

```text
+-------------------------------------------------------+------------------------+
| (12)  Neighborhood Game • 25/50       [o 24,500]      |               [::•]    |
|                                                       |------------------------|
|     ( MK )[//][//]   ( LN )[//][//]   ( RV )[//][//]  |  ACTION                |
|      4,200 [D]        1,850            3,400          |                        |
|     [Call 100]       [Fold]           [Check]         |  Raise to:     250     |
|                                                       |  [ Min ]    [1/2 Pot]  |
|  ( AJ )[//][//]         Pot: 350                      |  [ Pot ]    [All-In ]  |
|   6,100                 (o) (o)                       |  o--------●-----------o  |
|  [Raise 100]                                          |                        |
|               +---+ +---+ +---+ +---+ +---+           |  +------------------+  |
|               |K♠ | |7♥ | |2♣ | |///| |///|           |  |    Raise 250     |  |
|               +---+ +---+ +---+ +---+ +---+           |  +------------------+  |
|                                                       |  +------------------+  |
|                    +----+  +----+                     |  |     Call 100     |  |
|                   / A♠ /    \ K♥ \                    |  +------------------+  |
|                  +----+      +----+                   |  +------------------+  |
|                  You: 2,400 • Top Pair                |  |       Fold       |  |
+-------------------------------------------------------+------------------------+
|<------------------ 68% Zona da Mesa ----------------->|<--- 32% Polegar Dir. ->|
```

---

## 5. Estados Especiais e Modais de Borda

### 5.1 `Bankruptcy / Reload Modal` (100% Free-to-Play)
Exibido automaticamente quando o jogador zera em uma mesa de `Cash Game` e possui menos que o mínimo (`200`) no bankroll total:
- Título: `Out of Chips`
- Subtítulo: `Reload for free to keep playing — no real money, ever.`
- Ações disponíveis:
  1. **`Free Reload (+1,000)`** — Botão principal (`accentPrimary`), disponível periodicamente sem anúncios.
  2. **`Watch Ad (+1,500)`** — Botão secundário (`accentWarning`), opcional via *Rewarded Ad*.
  3. **`Back to Journey`** — Retorna à tela `Journey` para ajustar sala ou checar `Missions` / `Rewards`.

### 5.2 `Rewards` & `Wheel` Modais
- **`Rewards Modal`**: Lista limpa de recompensas disponíveis (`Daily Bonus` com streak de 7 dias, `Hourly Free Reload`, e `Rewarded Ad Bonus`). Sem contadores piscantes.
- **`Wheel Modal`**: Roleta geométrica minimalista com 8 fatias de prêmios em fichas (`500` a `25,000`) usando as cores do tema ativo. Um giro grátis diário + giros extras opcionais assistindo anúncio (*Rewarded Ad*).

### 5.3 `Membership Modal` (`Suited Plus`)
- Assinatura cosmética e de conveniência opcional (sem *pay-to-win*): remove anúncios intersticiais/opcionais de recarga, desbloqueia estilos exclusivos em `Faces`, `Backs`, `Themes` e `Chips`, e garante multiplicador de XP (`1.25×`) na `Season`.
