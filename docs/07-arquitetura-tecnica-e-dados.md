# 07 — Arquitetura Técnica, Stack e Modelagem de Dados

> **Produto:** Suited Poker (estética ultra-minimalista *dark mode* inspirada em *Offsuit Blackjack*)  
> **Escopo do MVP:** No-Limit Texas Hold'em (regras tradicionais), modos `Cash Games` e `Tournaments` (Sit & Go offline), mesas de **2 a 6 jogadores** (`2-max` a `6-max`), **100% single-player offline contra bots (IA)**, economia **100% Free-to-Play (Play Money)**.  
> **Plataformas & Orientação:** iOS e Android (cross-platform), orientação principal **Retrato (Portrait)** para uso com uma mão e suporte responsivo a **Paisagem (Landscape)**.

---

## Sumário

1. [Escolha e Justificativa da Stack Tecnológica](#1-escolha-e-justificativa-da-stack-tecnológica)
2. [Diagrama de Arquitetura em Camadas](#2-diagrama-de-arquitetura-em-camadas)
3. [Estrutura de Diretórios do Projeto](#3-estrutura-de-diretórios-do-projeto)
4. [Modelagem de Dados Local (SQLite, MMKV e Interfaces TypeScript)](#4-modelagem-de-dados-local)
5. [Fluxo de Sincronização Cross-Device (Sem Auth Tradicional)](#5-fluxo-de-sincronização-cross-device-sem-auth-tradicional)
6. [Performance, Memória e Responsividade (Portrait + Landscape)](#6-performance-memória-e-responsividade-portrait--landscape)
7. [Estratégia de Testes e Observabilidade Local](#7-estratégia-de-testes-e-observabilidade-local)

---

## 1. Escolha e Justificativa da Stack Tecnológica

A arquitetura do **Suited Poker** foi projetada sob três pilares: **fluidez tátil de 60/120fps**, **determinismo matemático do motor de poker** e **operação 100% offline-first com zero fricção de conta**.

| Camada / Domínio | Tecnologia Escolhida | Papel na Arquitetura | Alternativas Descartadas e Motivo |
| :--- | :--- | :--- | :--- |
| **Runtime Mobile** | **React Native + Expo (SDK 52+, New Architecture, Hermes)** em **TypeScript (`strict: true`)** | Base única iOS + Android com Fabric, TurboModules, JSI e builds nativos via Continuous Native Generation (CNG / EAS). | Flutter (menos aderência a bibliotecas JS compartilháveis em testes Node) e código nativo duplicado Swift/Kotlin (custo 2x maior para UI idêntica). |
| **Animações e Gestos** | **React Native Reanimated 3** + **React Native Gesture Handler** | Worklets no UI Thread para slider tátil de apostas, *card deal/flip*, movimentação de fichas e sheets estilo *Offsuit Blackjack*, respeitando `AccessibilityInfo.isReduceMotionEnabled()`. | `Animated` nativo do RN (limitado para lógica de gesto com detents/velocidade) e `PanResponder` (preso à JS thread, causando *jank*). |
| **Feedback Sensorial** | **expo-haptics** + **expo-av** | Hápticos sincronizados ao frame do evento semântico e pool de áudio pré-carregado de baixa latência (cartas, fichas, check, vitória). | Áudio carregado sob demanda (latência perceptível no *deal* rápido de cartas) ou vibração genérica `Vibration` (sem granularidade tátil Taptic Engine). |
| **Estado de UI** | **Zustand** | Store leve de sessão, estado da mesa e caches de UI com seletores granulares para evitar re-renders durante animações. | Redux Toolkit (boilerplate excessivo para estado efêmero de mesa) e React Context puro (re-renders em cascata na árvore da mesa). |
| **Persistência Local** | **expo-sqlite** (WAL mode) + **react-native-mmkv** (JSI) | SQLite para dados relacionais auditáveis (perfil, sessões, missões, conquistas, inventário, ledger econômico e snapshot de partida). MMKV para leitura síncrona (< 0.1 ms) de preferências, tema ativo e flags. | AsyncStorage (assíncrono e lento no boot) ou Realm (peso binário alto e acoplamento de modelos à camada de UI). |
| **Núcleo de Jogo** | **Poker Engine + Bot AI + Economy Rules em TypeScript Puro** | Pacote desacoplado de React Native/Expo; roda regras do NL Hold'em, avaliação de 7 cartas, *side pots* e 6 tiers de IA em mobile ou Node.js. | Lógica acoplada em hooks/componentes React (impossibilita simular 100k mãos em segundos e favorece bugs de *race condition*). |
| **Cloud Sync (Sem Auth)** | **Apple Game Center / iCloud (iOS)** + **Google Play Games Services v2 — Saved Games (Android)** | Sincronização opcional em `Settings -> Account` sem login/senha/e-mail, preservando entrada imediata como convidado. | Firebase Auth / backend próprio (exige conta tradicional, infraestrutura contínua de servidor e aumenta complexidade de privacidade). |
| **Monetização Leve** | **react-native-google-mobile-ads** (**Rewarded Ads opt-in** apenas) + **RevenueCat (`StoreKit 2` / `Play Billing`)** | Exclusivamente anúncios premiados voluntários para recargas/giros extras e assinatura opcional cosmética/sem anúncios (`Membership`). | Banners na mesa, interstitials forçados ou venda de pacotes de fichas (`Shop` removido; modelo 100% Play Money). |
| **Testes e Qualidade** | **Vitest** + **React Native Testing Library** + **Maestro** | Pirâmide completa: unitários/Monte Carlo na engine, testes de UI/acessibilidade e fluxos E2E reais em Portrait e Landscape. | Testes apenas manuais ou Appium pesado (manutenção frágil para gestos customizados). |

### 1.1 Detalhamento Técnico das Escolhas-Chave

#### A. React Native + Expo (New Architecture + Hermes + TypeScript Strict)
- **New Architecture (Fabric + TurboModules + JSI):** Elimina o gargalo da antiga *Bridge* assíncrona baseada em JSON. Permite que o `react-native-mmkv` leia o tema selecionado (`Abyss` por padrão) e configurações de áudio de forma síncrona no primeiro render, evitando *flash* de tema incorreto.
- **Hermes Engine:** Compila bytecode antecipadamente (AOT), diminuindo o tempo de *cold start* e o pico de memória RAM — essencial em aparelhos Android intermediários durante sequências rápidas de distribuição de cartas.
- **TypeScript Strict (`"strict": true`, `"noUncheckedIndexedAccess": true`):** Garante segurança em toda a manipulação de assentos (`0..5`), cartas e cálculos de potes inteiros (*Play Money* representado exclusivamente por inteiros).

#### B. Animações 60/120fps e Redução de Movimento
- O **Reanimated 3** executa *worklets* diretamente na UI Thread, mantendo animações do **slider tátil de apostas**, *card flip* 3D (`rotateY` + `perspective`), deslocamento de cartas do baralho aos assentos e movimentos de *Pot* imunes a eventuais micro-pausas da JS Thread (como cálculo de decisão da IA ou escrita em segundo plano no SQLite).
- O **Gesture Handler** fornece `Gesture.Pan()` e `Gesture.Tap()` nativos, garantindo resposta instantânea ao toque e *velocity handoff* com molas (*springs*) ao soltar o slider ou fechar modais do Hub.
- **Acessibilidade obrigatória:** O aplicativo consulta `AccessibilityInfo.isReduceMotionEnabled()` (com listener de mudança dinâmica) e propaga o estado para os hooks `useReducedMotion()` / `ReduceMotion.System` do Reanimated 3. Com redução de movimento ativa, animações de voo/rotação/overshoot degradam para transições suaves de `opacity` ou posicionamento direto.

#### C. Núcleo de Jogo 100% Agnóstico de Plataforma
- Os módulos `src/engine/`, `src/ai/` e `src/economy/` não possuem nenhum `import` de `react`, `react-native`, `expo-*`, `zustand` ou `sqlite`.
- Toda a lógica é baseada em **máquina de estados determinística** guiada por comandos (`ApplyActionCommand`, `DealNextHandCommand`, `AdvanceBlindLevelCommand`) e um gerador pseudoaleatório seedável (PRNG *Mulberry32* ou *Xorshift128+*).
- Benefício direto: a mesma engine que roda dentro do aplicativo mobile executa **100.000+ mãos de simulação Monte Carlo no Vitest em poucos segundos** em pipeline CI, validando winrates, distribuição de mãos e *edge cases* de *side pots*.

#### D. Sincronização Cross-Device Sem Auth Tradicional (e Limitações Cross-OS)
- O jogo adota postura **Guest-First**: no primeiro boot, o jogador entra diretamente no fluxo principal com um UUID local e um username aleatório amigável (estilo `bubbly_cosmos`), sem telas de cadastro, e-mail ou senha.
- Caso queira proteger seu progresso ou trocar de aparelho dentro do mesmo ecossistema, o usuário acessa `Settings -> Account` e faz a vinculação opcional:
  - **iOS (`Apple Game Center` + `iCloud`):** Utiliza um Config Plugin / módulo nativo Swift expondo `GKLocalPlayer` (identificação silenciosa via Game Center) e **iCloud CloudKit Private Database (`CKDatabase`) / `NSUbiquitousKeyValueStore`** para persistir o payload compactado de save (`CloudSavePayload`). *(Nota técnica: o pacote `expo-apple-authentication` pode ser mantido opcionalmente apenas se no futuro houver necessidade de Sign in with Apple; no MVP sem login tradicional, GameKit + CloudKit entregam vinculação transparente sem tela de credenciais).*
  - **Android (`Google Play Games Services v2` — Saved Games / Snapshots):** Utiliza a API oficial de **Snapshots** do PGS v2 via módulo nativo Kotlin + Expo Config Plugin, gravando o save criptografado na pasta privada `AppData` da conta Google Play Games do usuário.
- **Limitação explícita Cross-OS:** Sem um servidor intermediário de contas e sem login próprio, a sincronização nativa opera **exclusivamente intra-ecossistema**:
  - **iOS ↔ iOS** (iPhone ↔ iPad ↔ novo iPhone via iCloud/Game Center).
  - **Android ↔ Android** (celular Android ↔ tablet Android via Google Play Games).
  - **iOS ↔ Android não é sincronizado automaticamente no MVP.** Essa é uma decisão deliberada para manter infraestrutura de backend em custo zero, operação 100% offline-first e mínima exposição de dados pessoais (conformidade LGPD/GDPR por design). Caso o recurso `"Online Multiplayer"` (atualmente marcado como `"Coming soon!"`) seja ativado em fases pós-MVP, um backend dedicado poderá oferecer vinculação cross-OS opcional.

#### E. Monetização Leve e Ética (Play Money)
- **Zero venda de fichas:** A tela `Shop` e o recurso `Reels` **não existem** no Suited Poker. Fichas são **100% Play Money**, obtidas por recarga gratuita periódica, bônus diário (`Rewards`), roleta (`Wheel`), missões/conquistas e mesas ganhas.
- **Rewarded Ads Opt-In (`react-native-google-mobile-ads`):** Anúncios premiados aparecem **apenas quando o jogador escolhe** clicar para resgatar um bônus adicional ou recarga acelerada. Nunca há banners sobre a mesa de poker e nunca há anúncios intersticiais entre mãos.
- **Assinatura `Membership` (`RevenueCat` + `StoreKit 2` / `Google Play Billing`):** Assinatura opcional que remove os anúncios dos resgates premiados (*Ad-Free Rewards*) e desbloqueia benefícios cosméticos exclusivos (`Faces`, `Backs`, `Themes`, `Chips` ou trilha de `Season`), sem jamais vender vantagem competitiva na IA ou pacotes diretos de fichas.

---

## 2. Diagrama de Arquitetura em Camadas

O diagrama abaixo representa as cinco camadas arquiteturais e a direção estrita das dependências (a camada de domínio não conhece infraestrutura nem interface gráfica).

```mermaid
flowchart TD
    subgraph Presentation["1. Presentation / UI Layer (React Native + Expo)"]
        Screens["Screens: Home, Journey, Game Table, Hub 2x4, Profile"]
        TableUI["Table Canvas: 2-max a 6-max, Cartas, Chips, Badges Coming soon!"]
        Controls["Action Bar: Fold, Check/Call, Raise, Gesture Bet Slider"]
        ThemeMgr["Theme Engine: 8 Temas Canonicos (Padrao Abyss)"]
    end

    subgraph State["2. State / Store Layer"]
        Zustand["Zustand Stores + Seletores Granulares"]
        Reanimated["Reanimated 3 SharedValues (UI Thread 60/120fps)"]
        Hooks["Hooks de Sessao, Audio, Haptics e Layout Responsivo"]
    end

    subgraph Domain["3. Domain / Engine Layer (TypeScript Puro - Zero RN)"]
        PokerEngine["Poker Engine: NL Hold'em, Cash & Tournaments, Side Pots, PRNG"]
        BotAI["Bot AI: 6 Tiers (Rookie a Master) + Estimador de Equity"]
        Economy["Economy & Progression: Play Money, Wheel, Rewards, Season, Missions, Achievements"]
    end

    subgraph Data["4. Data / Storage Layer (Offline-First)"]
        MMKV["react-native-mmkv (JSI Sync): Settings, Tema, Cosmeticos, Flags"]
        SQLite["expo-sqlite (WAL Mode): Profile, Ledger, Missions, Sessions, Match Snapshot"]
        CloudMerge["Sync & Conflict Resolver (Merge Deterministico)"]
    end

    subgraph Native["5. Native Bridges & Platform Services"]
        HapticsAudio["expo-haptics + expo-av (Audio Pool Pre-carregado)"]
        AdMob["AdMob (Exclusivo Rewarded Ads Opt-In)"]
        Billing["RevenueCat (StoreKit 2 / Play Billing - Membership)"]
        CloudBridge["iOS Game Center + iCloud / Android Play Games v2 Snapshots"]
        Sentry["Sentry SDK (Privacy-First & Opt-Out)"]
    end

    Screens --> Zustand
    TableUI --> Reanimated
    Controls --> Reanimated
    Controls --> Zustand
    ThemeMgr --> MMKV

    Zustand --> Hooks
    Zustand --> PokerEngine
    Zustand --> Economy
    Hooks --> HapticsAudio
    Hooks --> Reanimated

    PokerEngine --> BotAI
    Economy --> PokerEngine

    Zustand --> SQLite
    Zustand --> MMKV
    CloudMerge --> SQLite
    CloudMerge --> MMKV

    Hooks --> AdMob
    Hooks --> Billing
    CloudMerge --> CloudBridge
    Zustand --> Sentry
```

### Regras de Fronteira entre Camadas
1. **Isolamento do Domínio (`src/engine`, `src/ai`, `src/economy`):** Nunca referencia `React`, `Zustand`, `SQLite` ou APIs de plataforma. Recebe objetos simples (POJOs) e retorna novos estados + lista de eventos de domínio (ex: `PotAwardedEvent`, `MissionProgressedEvent`, `SnapshotDirtyEvent`).
2. **Orquestração na Camada de Estado/Serviços:** Os adaptadores em `src/stores/` e `src/services/` consomem os eventos emitidos pelo domínio para disparar efeitos colaterais: persistir transações no `wallet_transactions`, gravar `match_snapshot` no SQLite, disparar som/háptico no momento visual correto e atualizar seletores granulares da UI.
3. **Sem estado de animação no React:** Drag do slider de apostas, rotação de cartas e giro da `Wheel` acontecem em `SharedValue` dentro do Reanimated 3. A Store recebe apenas o evento final consolidado (ex: valor exato confirmado no `Raise`).

---

## 3. Estrutura de Diretórios do Projeto

A organização de pastas separa claramente código puro de domínio, adaptadores de infraestrutura, sistema visual (*tokens* dos 8 temas) e telas do aplicativo.

```text
suited-poker/
├── app.config.ts                     # Config dinamica Expo (Info.plist 120fps, plugins nativos)
├── package.json
├── tsconfig.json                     # strict: true, path aliases (@engine/*, @theme/*, etc.)
├── vitest.config.ts                  # Configuracao de testes unitarios e simulacoes Monte Carlo
├── maestro/                          # Suites E2E mobile (Portrait e Landscape)
│   ├── cash_6max_portrait.yaml
│   ├── tournament_landscape.yaml
│   └── snapshot_recovery.yaml
├── plugins/                          # Expo Config Plugins customizados
│   ├── withGameCenterAndICloud.ts    # Entitlements GameKit + iCloud CloudKit (iOS)
│   └── withPlayGamesSnapshots.ts     # Play Games Services v2 App ID + Saved Games (Android)
└── src/
    ├── app/                          # Bootstrap, Splash preloader, GestureHandlerRootView, navegacao
    │   ├── AppRoot.tsx
    │   ├── SplashOrchestrator.ts     # Pre-load de MMKV, SQLite, fontes e audio pool
    │   └── NavigationRoot.tsx
    │
    ├── engine/                       # [PURO TS] Nucleo deterministico No-Limit Texas Hold'em
    │   ├── types.ts                  # Card, Rank, Suit, Seat, Pot, GameStateSnapshot, Action
    │   ├── prng.ts                   # PRNG seedavel (Mulberry32) para baralho e replays
    │   ├── deck.ts                   # Embaralhamento Fisher-Yates deterministico
    │   ├── handEvaluator.ts          # Avaliador rapido de 7 cartas (rank absoluto + kickers)
    │   ├── potManager.ts             # Calculo de Main Pot, Side Pots em cascata e odd chips
    │   ├── bettingRules.ts           # Min-raise, All-In incompleto, Heads-Up SB/Button
    │   ├── tournamentClock.ts        # Estrutura de blinds e eliminacoes para Sit & Go offline
    │   ├── tableStateMachine.ts      # Transicoes de street: preflop -> flop -> turn -> river -> showdown
    │   └── index.ts
    │
    ├── ai/                           # [PURO TS] Inteligencia Artificial dos Bots (6 Niveis)
    │   ├── profiles.ts               # Parametros por tier: Rookie, Casual, Regular, Shark, Pro, Master
    │   ├── preflopRanges.ts          # Matrizes 169 maos iniciais ajustadas por posicao e mesa (2-max..6-max)
    │   ├── postflopEvaluator.ts      # Forca feita, draws/outs, texture do board e fold equity
    │   ├── betSizing.ts              # Calculo de sizing contextual (c-bet, value, bluff, jam)
    │   ├── decisionEngine.ts         # Funcao pura decideBotAction(view, profile, prng)
    │   └── humanizer.ts              # Delay simulado natural (respeitando ritmo da mesa)
    │
    ├── economy/                      # [PURO TS] Regras de Play Money, Salas e Progressao
    │   ├── rooms.ts                  # Catalogo das 6 salas canonicas (Kitchen Table .. Monte Carlo Private)
    │   ├── comingSoon.ts             # Flags/metadados: Omaha (PLO), Short Deck, Spin & Go, Private Tables, Online Multiplayer
    │   ├── walletRules.ts            # Regras de recarga gratuita, bonus diario, Rewarded Ad bonus
    │   ├── wheelConfig.ts            # Fatias e pesos RNG da Wheel
    │   ├── missionsCatalog.ts        # Templates de missoes diarias/semanais (tela Journey)
    │   ├── achievementsCatalog.ts    # Conquistas permanentes (tela Journey)
    │   ├── seasonCatalog.ts          # Curva de XP, niveis e recompensas da Season
    │   └── cosmeticsCatalog.ts       # Catalogo de Faces, Backs, Chips e 8 Themes canonicos
    │
    ├── stores/                       # Zustand Stores com seletores granulares
    │   ├── useTableStore.ts          # Estado da mesa ativa + dispatch de acoes na Engine/AI
    │   ├── usePlayerStore.ts         # Perfil, saldo Play Money, metricas basicas e vinculacao cloud
    │   ├── useProgressionStore.ts    # Season, Missions, Achievements, inventário e equipados
    │   ├── useSettingsStore.ts       # Preferencias (Audio, Haptics, Bet Shortcuts, Privacy Opt-Out)
    │   └── useUiStore.ts             # Modais ativos, toasts, ReduceMotion, orientacao corrente
    │
    ├── storage/                      # Camada de persistencia offline-first
    │   ├── mmkv.ts                   # Instancia e helpers tipados MMKV
    │   ├── sqliteClient.ts           # Conexao expo-sqlite, WAL mode e runner de migrations
    │   ├── migrations/
    │   │   └── 001_initial_schema.ts # DDL das 8 tabelas principais
    │   └── repositories/
    │       ├── profileRepo.ts
    │       ├── ledgerRepo.ts         # Insercao atomica em wallet_transactions + update saldo
    │       ├── progressionRepo.ts    # Season, Missions, Achievements, Cosmetics
    │       ├── sessionRepo.ts        # Historico resumido em game_sessions
    │       └── snapshotRepo.ts       # Save/Load/Clear de match_snapshot
    │
    ├── services/                     # Adaptadores de Native Bridges e Cloud Sync
    │   ├── audioService.ts           # Pool expo-av pre-carregado
    │   ├── hapticsService.ts         # Wrapper expo-haptics respeitando Settings
    │   ├── adsService.ts             # AdMob exclusivamente Rewarded Ads opt-in
    │   ├── billingService.ts         # RevenueCat (StoreKit 2 / Play Billing) apenas para Membership
    │   ├── cloudSync/
    │   │   ├── types.ts              # CloudSavePayload, CloudProvider
    │   │   ├── conflictResolver.ts   # Merge deterministico offline-first
    │   │   ├── iosCloudAdapter.ts    # Game Center + iCloud CloudKit
    │   │   ├── androidCloudAdapter.ts# Google Play Games Services v2 Snapshots
    │   │   └── syncManager.ts        # Orquestrador pull/merge/push
    │   ├── usernameGenerator.ts      # Gerador estilo bubbly_cosmos no 1o boot
    │   └── telemetryService.ts       # Sentry privacy-first + opt-out em Privacy
    │
    ├── theme/                        # Design System estilo Offsuit Blackjack
    │   ├── themes.ts                 # Os 8 temas canonicos (Black, Abyss [default], Horizon, Twilight, Ember, Smolder, Haze, Smoke)
    │   ├── typography.ts             # Escala tipografica tabular-nums para stacks e blinds
    │   ├── spacing.ts                # Grid, raios, safe areas
    │   └── responsiveLayout.ts       # Breakpoints Portrait (1 mao) e Landscape + coordenadas 2-max..6-max
    │
    ├── components/                   # Componentes de UI reutilizaveis
    │   ├── table/
    │   │   ├── PokerTableCanvas.tsx  # Feltro minimalista e layout responsivo dos assentos
    │   │   ├── SeatPod.tsx           # Avatar/username, stack, dealer button, status badge
    │   │   ├── PlayingCard.tsx       # Carta animada Reanimated 3 (Faces & Backs customizaveis)
    │   │   ├── ChipStack.tsx         # Representacao visual de Chips customizaveis
    │   │   ├── CommunityBoard.tsx    # Flop, Turn, River e indicador de Pot/Side Pots
    │   │   ├── ActionBar.tsx         # Fold, Check/Call, Raise/All-In (sem chat)
    │   │   └── BetSliderControl.tsx  # Slider tatil Gesture Handler + atalhos fracionarios
    │   ├── hub/
    │   │   ├── HubGrid2x4.tsx        # Grade simetrica 2x4 (Rewards, Wheel, Faces, Backs, Themes, Chips, Membership, Settings)
    │   │   └── ComingSoonBadge.tsx   # Badge "Coming soon!" reutilizavel
    │   └── common/
    │       ├── BottomSheet.tsx       # Sheet com drag-to-dismiss 1:1
    │       └── PressableScale.tsx    # Feedback tatil scale 0.97 em 100-150ms
    │
    ├── screens/                      # Telas do aplicativo (rotulos EN-US)
    │   ├── HomeScreen.tsx            # Abertura rapida, Resume Match, acesso a Journey e Hub 2x4
    │   ├── JourneyScreen.tsx         # 6 Salas Canonicas + Season + Missions & Achievements + modos Coming soon!
    │   ├── TableScreen.tsx           # Mesa de poker Portrait / Landscape
    │   ├── ProfileScreen.tsx         # Username estilo bubbly_cosmos + apenas metricas basicas
    │   └── hub/                      # Telas/Sheets dos 8 itens do Menu Hub (sem Shop e sem Reels)
    │       ├── RewardsScreen.tsx     # Recarga gratuita, Daily Bonus, Rewarded Ad opt-in
    │       ├── WheelScreen.tsx       # Roleta diaria de Play Money e cosmeticos
    │       ├── FacesScreen.tsx       # Customizacao de faces das cartas
    │       ├── BacksScreen.tsx       # Customizacao de versos das cartas
    │       ├── ThemesScreen.tsx      # Seletor dos 8 temas canonicos
    │       ├── ChipsScreen.tsx       # Customizacao visual das fichas
    │       ├── MembershipScreen.tsx  # Assinatura opcional (Ad-Free Rewards + cosmeticos)
    │       └── SettingsScreen.tsx    # Audio, Haptics, Table Rules, Account (Game Center/Play Games), Privacy
    │
    └── assets/                       # Recursos estaticos locais
        ├── fonts/
        ├── audio/                    # deal.wav, flip.wav, chip.wav, check.wav, win.wav, wheel_tick.wav
        └── vectors/                  # Icones e geometrias das cartas/fichas
```

---

## 4. Modelagem de Dados Local

A persistência segue a estratégia híbrida **SQLite + MMKV**:
- **SQLite (`expo-sqlite` com `WAL mode`)**: fonte da verdade relacional e transacional para tudo que exige integridade, consultas históricas ou recuperação de crash (`player_profile`, `season_progress`, `missions`, `achievements`, `cosmetics_inventory`, `wallet_transactions`, `game_sessions`, `match_snapshot`).
- **MMKV (`react-native-mmkv`)**: cache síncrono para configurações imediatas, tema ativo e flags de sessão.

### 4.1 Chaves Rápidas em MMKV

| Chave MMKV | Tipo | Valor Padrão | Uso |
| :--- | :--- | :--- | :--- |
| `settings.soundEnabled` | `boolean` | `true` | Liga/desliga pool de efeitos sonoros (`expo-av`). |
| `settings.hapticsEnabled` | `boolean` | `true` | Liga/desliga feedback tátil (`expo-haptics`). |
| `settings.autoMuckEnabled` | `boolean` | `true` | Oculta automaticamente mãos perdedoras no *Showdown*. |
| `settings.fourColorDeck` | `boolean` | `false` | Alterna naipes clássicos (2 cores) vs 4 cores na face ativa. |
| `settings.privacyDiagnosticsOptIn` | `boolean` | `true` | Controle de opt-out do Sentry em `Settings -> Privacy`. |
| `cosmetics.equippedTheme` | `string` | `"Abyss"` | Um dos 8 temas canônicos carregado antes do 1º frame. |
| `cosmetics.equippedFace` | `string` | `"classic_minimal"` | ID da face de carta equipada. |
| `cosmetics.equippedBack` | `string` | `"suited_obsidian"` | ID do verso de carta equipado. |
| `cosmetics.equippedChip` | `string` | `"matte_clay"` | ID do estilo de ficha equipado. |
| `economy.lastFreeRefillAt` | `number` | `0` | Timestamp UTC da última recarga gratuita periódica. |
| `economy.lastDailyBonusAt` | `number` | `0` | Timestamp UTC do último resgate diário em `Rewards`. |
| `economy.lastWheelSpinAt` | `number` | `0` | Timestamp UTC do último giro gratuito na `Wheel`. |
| `table.lastPreferredMode` | `string` | `"cash"` | Último modo selecionado (`"cash"` ou `"tournament"`). |
| `table.lastPreferredSeats` | `number` | `6` | Último tamanho de mesa selecionado (`2` a `6`). |
| `account.cloudSyncEnabled` | `boolean` | `false` | Indica se o jogador vinculou Game Center/iCloud ou Play Games. |

---

### 4.2 Schema SQL Completo (SQLite)

Todas as quantias de fichas (`Play Money`) são armazenadas como **`INTEGER`** para evitar qualquer erro de arredondamento de ponto flutuante. Todas as operações de alteração de saldo ocorrem dentro de transações SQLite (`BEGIN IMMEDIATE ... COMMIT`) em conjunto com a inserção no ledger `wallet_transactions`.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;

-- 1. Perfil do Jogador (Guest-First + Metricas Basicas + Metadados de Sync)
CREATE TABLE IF NOT EXISTS player_profile (
  id TEXT PRIMARY KEY NOT NULL,                       -- UUID v4 local gerado no 1o boot
  username TEXT NOT NULL,                             -- Ex: "bubbly_cosmos"
  chip_balance INTEGER NOT NULL DEFAULT 1000 CHECK (chip_balance >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 0 CHECK (level >= 0),

  -- Apenas metricas basicas exibidas no Profile
  hands_played INTEGER NOT NULL DEFAULT 0 CHECK (hands_played >= 0),
  hands_won INTEGER NOT NULL DEFAULT 0 CHECK (hands_won >= 0),
  biggest_pot INTEGER NOT NULL DEFAULT 0 CHECK (biggest_pot >= 0),
  best_hand_category TEXT,                            -- Ex: "Royal Flush", "Full House"
  best_hand_cards_json TEXT,                          -- Ex: ["As","Ks","Qs","Js","Ts"]
  tournaments_won INTEGER NOT NULL DEFAULT 0 CHECK (tournaments_won >= 0),
  current_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  best_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),

  -- Estado de assinatura Membership (sincronizado via RevenueCat)
  membership_active INTEGER NOT NULL DEFAULT 0 CHECK (membership_active IN (0, 1)),
  membership_expires_at INTEGER,                      -- Epoch ms UTC ou NULL

  -- Vinculacao opcional sem auth tradicional (Settings -> Account)
  cloud_provider TEXT CHECK (cloud_provider IN ('apple_icloud', 'google_play_games')),
  cloud_player_id TEXT,                               -- Game Center ID ou Play Games Player ID
  sync_counter INTEGER NOT NULL DEFAULT 0 CHECK (sync_counter >= 0),
  last_synced_at INTEGER,                             -- Epoch ms UTC

  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 2. Progresso de Temporada (acessivel na tela Journey)
CREATE TABLE IF NOT EXISTS season_progress (
  season_id TEXT PRIMARY KEY NOT NULL,                -- Ex: "season_01_obsidian"
  season_xp INTEGER NOT NULL DEFAULT 0 CHECK (season_xp >= 0),
  current_tier INTEGER NOT NULL DEFAULT 1 CHECK (current_tier >= 1),
  claimed_free_tiers_json TEXT NOT NULL DEFAULT '[]', -- Array JSON de numeros de tiers resgatados
  claimed_member_tiers_json TEXT NOT NULL DEFAULT '[]',
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 3. Missoes Diarias e Semanais (acessivel em Journey -> Missions & Achievements)
CREATE TABLE IF NOT EXISTS missions (
  mission_id TEXT PRIMARY KEY NOT NULL,               -- ID unico da instancia (ex: "daily_20261211_win3")
  template_code TEXT NOT NULL,                        -- Codigo no catalogo (ex: "win_hands_cash")
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly')),
  title_en TEXT NOT NULL,                             -- Rotulo EN-US (ex: "Win 5 Cash Hands")
  description_en TEXT NOT NULL,
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  current_value INTEGER NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  reward_chips INTEGER NOT NULL DEFAULT 0 CHECK (reward_chips >= 0),
  reward_season_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_season_xp >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'claimed', 'expired')),
  expires_at INTEGER NOT NULL,
  completed_at INTEGER,
  claimed_at INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_missions_status_expires
  ON missions (status, expires_at);

-- 4. Conquistas Permanentes (acessivel em Journey -> Missions & Achievements)
CREATE TABLE IF NOT EXISTS achievements (
  achievement_code TEXT PRIMARY KEY NOT NULL,         -- Ex: "first_royal_flush", "beat_monte_carlo"
  title_en TEXT NOT NULL,
  description_en TEXT NOT NULL,
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  current_value INTEGER NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  reward_chips INTEGER NOT NULL DEFAULT 0 CHECK (reward_chips >= 0),
  reward_cosmetic_id TEXT,                            -- Opcional: cosmetico desbloqueado pela conquista
  unlocked_at INTEGER,                                -- NULL enquanto bloqueada
  claimed_at INTEGER,                                 -- NULL enquanto recompensa nao resgatada
  updated_at INTEGER NOT NULL
);

-- 5. Inventario de Cosmeticos (Faces, Backs, Themes, Chips)
CREATE TABLE IF NOT EXISTS cosmetics_inventory (
  cosmetic_id TEXT PRIMARY KEY NOT NULL,              -- Ex: "theme_abyss", "theme_ember", "face_noir"
  category TEXT NOT NULL CHECK (category IN ('face', 'back', 'theme', 'chip')),
  display_name_en TEXT NOT NULL,                      -- Ex: "Abyss", "Black", "Ember"
  unlock_source TEXT NOT NULL CHECK (
    unlock_source IN ('default', 'season', 'wheel', 'achievement', 'membership', 'level')
  ),
  is_equipped INTEGER NOT NULL DEFAULT 0 CHECK (is_equipped IN (0, 1)),
  unlocked_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cosmetics_category_equipped
  ON cosmetics_inventory (category, is_equipped);

-- 6. Ledger Economico Local Anti-Bug (Append-Only para Auditoria de Play Money)
CREATE TABLE IF NOT EXISTS wallet_transactions (
  tx_id TEXT PRIMARY KEY NOT NULL,                    -- UUID v4 da transacao
  player_id TEXT NOT NULL REFERENCES player_profile(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (
    tx_type IN (
      'initial_grant',
      'free_refill',
      'daily_bonus',
      'wheel_spin',
      'rewarded_ad_bonus',
      'mission_claim',
      'achievement_claim',
      'season_claim',
      'cash_buy_in',
      'cash_top_up',
      'cash_cash_out',
      'tournament_buy_in',
      'tournament_payout',
      'cloud_merge_adjustment'
    )
  ),
  amount INTEGER NOT NULL,                            -- Positivo (credito) ou Negativo (debito)
  balance_before INTEGER NOT NULL CHECK (balance_before >= 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reference_id TEXT,                                  -- session_id, mission_id, wheel_spin_id etc.
  metadata_json TEXT,                                 -- Contexto compacto (ex: sala, placement)
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_created
  ON wallet_transactions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_type_ref
  ON wallet_transactions (tx_type, reference_id);

-- 7. Historico Resumido de Sessoes / Torneios (para analise e estatisticas locais)
CREATE TABLE IF NOT EXISTS game_sessions (
  session_id TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('cash', 'tournament')),
  room_id TEXT NOT NULL CHECK (
    room_id IN (
      'kitchen_table',
      'neighborhood_game',
      'downtown_cardroom',
      'velvet_lounge',
      'high_roller_suite',
      'monte_carlo_private'
    )
  ),
  table_size INTEGER NOT NULL CHECK (table_size BETWEEN 2 AND 6),
  ai_difficulty TEXT NOT NULL CHECK (
    ai_difficulty IN ('Rookie', 'Casual', 'Regular', 'Shark', 'Pro', 'Master')
  ),
  buy_in_total INTEGER NOT NULL CHECK (buy_in_total >= 0),
  cash_out_total INTEGER NOT NULL DEFAULT 0 CHECK (cash_out_total >= 0),
  net_profit INTEGER NOT NULL DEFAULT 0,
  hands_played INTEGER NOT NULL DEFAULT 0 CHECK (hands_played >= 0),
  hands_won INTEGER NOT NULL DEFAULT 0 CHECK (hands_won >= 0),
  biggest_pot INTEGER NOT NULL DEFAULT 0 CHECK (biggest_pot >= 0),
  best_hand_category TEXT,
  tournament_placement INTEGER,                       -- 1..6 em Tournaments, NULL em Cash Games
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_sessions_started
  ON game_sessions (started_at DESC);

-- 8. Snapshot Atomico para Retomar Cash Game ou Tournament Interrompido
CREATE TABLE IF NOT EXISTS match_snapshot (
  snapshot_id TEXT PRIMARY KEY NOT NULL DEFAULT 'active_match', -- Apenas 1 mesa ativa offline por vez
  session_id TEXT NOT NULL REFERENCES game_sessions(session_id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('cash', 'tournament')),
  room_id TEXT NOT NULL,
  table_size INTEGER NOT NULL CHECK (table_size BETWEEN 2 AND 6),
  hand_number INTEGER NOT NULL CHECK (hand_number >= 1),
  blind_level INTEGER NOT NULL DEFAULT 1 CHECK (blind_level >= 1),
  state_json TEXT NOT NULL,                           -- Serializacao de GameStateSnapshot
  integrity_hash TEXT NOT NULL,                       -- SHA-256 local do state_json para detectar corrupcao
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  updated_at INTEGER NOT NULL
);
```

---

### 4.3 Schemas JSON e Interfaces TypeScript Principais

As interfaces abaixo residem entre `src/engine/types.ts`, `src/economy/` e `src/services/cloudSync/types.ts`, garantindo contrato único entre Engine, SQLite e Cloud Sync.

```typescript
// ============================================================================
// IDENTIFICADORES CANONICOS DO SUITED POKER
// ============================================================================

export type RoomId =
  | 'kitchen_table'
  | 'neighborhood_game'
  | 'downtown_cardroom'
  | 'velvet_lounge'
  | 'high_roller_suite'
  | 'monte_carlo_private';

export type AiDifficulty =
  | 'Rookie'
  | 'Casual'
  | 'Regular'
  | 'Shark'
  | 'Pro'
  | 'Master';

export interface RoomConfig {
  id: RoomId;
  nameEn:
    | 'Kitchen Table'
    | 'Neighborhood Game'
    | 'Downtown Cardroom'
    | 'Velvet Lounge'
    | 'High Roller Suite'
    | 'Monte Carlo Private';
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  aiDifficulty: AiDifficulty;
  unlockLevel: number;
}

export type ThemeId =
  | 'Black'
  | 'Abyss' // Padrao no 1o boot
  | 'Horizon'
  | 'Twilight'
  | 'Ember'
  | 'Smolder'
  | 'Haze'
  | 'Smoke';

export type GameMode = 'cash' | 'tournament';

export type ComingSoonFeatureId =
  | 'omaha_plo'
  | 'short_deck'
  | 'spin_and_go'
  | 'private_tables'
  | 'online_multiplayer';

export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 14 = Ace
export type CardCode = `${'2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A'}${Suit}`;

export type HandCategory =
  | 'High Card'
  | 'One Pair'
  | 'Two Pair'
  | 'Three of a Kind'
  | 'Straight'
  | 'Flush'
  | 'Full House'
  | 'Four of a Kind'
  | 'Straight Flush'
  | 'Royal Flush';

// ============================================================================
// 1. PLAYER PROFILE (Perfil do Jogador - Metricas Basicas + Sem Auth)
// ============================================================================

export interface PlayerBasicStats {
  handsPlayed: number;
  wins: number;
  biggestPot: number;
  bestHand: {
    category: HandCategory;
    cards: CardCode[];
  } | null;
  tournamentsWon: number;
  currentStreak: number;
  bestStreak: number;
}

export interface EquippedCosmetics {
  theme: ThemeId;
  faceId: string;
  backId: string;
  chipId: string;
}

export interface CloudBinding {
  provider: 'apple_icloud' | 'google_play_games' | null;
  cloudPlayerId: string | null;
  lastSyncedAt: number | null;
}

export interface PlayerProfile {
  id: string; // UUID v4 gerado localmente no 1o boot
  username: string; // Ex: "bubbly_cosmos"
  chipBalance: number; // Play Money inteiro >= 0
  xp: number;
  level: number;
  stats: PlayerBasicStats;
  equippedCosmetics: EquippedCosmetics;
  membershipActive: boolean;
  membershipExpiresAt: number | null;
  cloudBinding: CloudBinding;
  syncCounter: number; // Contador monotonico incrementado a cada mutacao relevante
  createdAt: number;
  updatedAt: number;
}

// ============================================================================
// 2. GAME STATE SNAPSHOT (Retomada de Cash Game / Tournament Interrompido)
// ============================================================================

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
export type SeatStatus = 'active' | 'folded' | 'all_in' | 'busted' | 'sitting_out';

export interface SeatSnapshot {
  seatIndex: number; // 0..5 (0 sempre e o jogador humano na UI canonica)
  isHuman: boolean;
  displayName: string; // Ex: "bubbly_cosmos" ou nome do bot
  botTier: AiDifficulty | null;
  botPersonaId: string | null;
  stack: number;
  currentBetInStreet: number;
  totalCommittedInHand: number;
  holeCards: [CardCode, CardCode] | null;
  status: SeatStatus;
  hasActedThisRound: boolean;
}

export interface SidePotSnapshot {
  potIndex: number;
  amount: number;
  eligibleSeatIndices: number[];
}

export interface BlindStateSnapshot {
  level: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  handsPlayedAtLevel: number;
  handsPerLevel: number | null; // NULL em Cash Games; ex: 8 maos em Sit & Go
}

export interface GameStateSnapshot {
  schemaVersion: 1;
  sessionId: string;
  mode: GameMode;
  roomId: RoomId;
  maxSeats: 2 | 3 | 4 | 5 | 6;
  aiDifficulty: AiDifficulty;
  handNumber: number;
  dealerSeatIndex: number;
  smallBlindSeatIndex: number;
  bigBlindSeatIndex: number;
  actingSeatIndex: number | null;
  lastAggressorSeatIndex: number | null;
  street: Street;
  minRaiseDelta: number;
  currentHighBet: number;
  blinds: BlindStateSnapshot;
  pots: SidePotSnapshot[]; // pots[0] = Main Pot, pots[1..n] = Side Pots
  communityCards: CardCode[]; // 0 a 5 cartas
  deckState: {
    seed: number;
    shuffledOrder: CardCode[]; // Persistido apenas no SQLite criptografado/hasheado para retomada fiel
    cursor: number;
  };
  seats: SeatSnapshot[];
  eliminationOrder: number[]; // Ordem de eliminacao de assentos em Tournaments
  savedAt: number;
}

// ============================================================================
// 3. HAND RESULT SUMMARY (Saida da Engine ao concluir uma mao)
// ============================================================================

export interface PotPayout {
  potIndex: number;
  potAmount: number;
  winnerSeatIndices: number[];
  amountPerWinner: number;
  oddChipRecipientSeatIndex: number | null;
  winningCategory: HandCategory | null; // NULL quando todos os outros deram Fold
  winningFiveCards: CardCode[] | null;
}

export interface HandResultSummary {
  handId: string;
  sessionId: string;
  handNumber: number;
  mode: GameMode;
  roomId: RoomId;
  totalPot: number;
  endedByFold: boolean;
  payouts: PotPayout[];
  humanSeatIndex: number;
  humanNetDelta: number; // Lucro/prejuizo liquido do jogador na mao
  humanBestCategory: HandCategory | null;
  humanBestFiveCards: CardCode[] | null;
  humanWonHand: boolean;
  bustedSeatIndices: number[];
  timestamp: number;
}

// ============================================================================
// 4. CLOUD SAVE PAYLOAD (iCloud CloudKit / Google Play Games Snapshots)
// ============================================================================

export interface CloudSavePayload {
  schemaVersion: 1;
  playerId: string;
  username: string;
  cloudProvider: 'apple_icloud' | 'google_play_games';
  sourceDeviceId: string;
  syncCounter: number; // Contador monotonico para resolver precedencia
  updatedAt: number;

  profile: {
    chipBalance: number;
    xp: number;
    level: number;
    stats: PlayerBasicStats;
    equippedCosmetics: EquippedCosmetics;
  };

  progression: {
    unlockedCosmeticIds: string[];
    unlockedAchievementCodes: string[];
    claimedAchievementCodes: string[];
    season: {
      seasonId: string;
      seasonXp: number;
      currentTier: number;
      claimedFreeTiers: number[];
      claimedMemberTiers: number[];
    } | null;
  };

  economyMarkers: {
    lastFreeRefillAt: number;
    lastDailyBonusAt: number;
    lastWheelSpinAt: number;
  };

  payloadChecksum: string; // SHA-256 dos campos acima para validar integridade no pull
}
```

### 4.4 As 6 Salas Canônicas (Tabela de Referência de Dados)

As constantes definidas em `src/economy/rooms.ts` devem seguir exatamente esta matriz canônica:

| Ordem | `roomId` | Rótulo UI (`nameEn`) | Blinds (`SB/BB`) | `minBuyIn` | Dificuldade IA (`aiDifficulty`) |
| :---: | :--- | :--- | :---: | :---: | :---: |
| 1 | `kitchen_table` | `Kitchen Table` | `5/10` | `200` | `Rookie` |
| 2 | `neighborhood_game` | `Neighborhood Game` | `25/50` | `1,000` | `Casual` |
| 3 | `downtown_cardroom` | `Downtown Cardroom` | `100/200` | `5,000` | `Regular` |
| 4 | `velvet_lounge` | `Velvet Lounge` | `500/1,000` | `25,000` | `Shark` |
| 5 | `high_roller_suite` | `High Roller Suite` | `2,500/5,000` | `150,000` | `Pro` |
| 6 | `monte_carlo_private` | `Monte Carlo Private` | `25,000/50,000` | `1,500,000` | `Master` |

---

## 5. Fluxo de Sincronização Cross-Device (Sem Auth Tradicional)

O Suited Poker elimina telas de login/e-mail/senha. Todo jogador começa imediatamente como convidado e, caso deseje respaldo na nuvem entre dispositivos do mesmo sistema operacional (**iOS ↔ iOS** ou **Android ↔ Android**), realiza a vinculação opcional em `Settings -> Account`.

### 5.1 Diagrama de Sequência de Boot, Vinculação e Merge

```mermaid
sequenceDiagram
    participant Player as "Jogador"
    participant AppUI as "Suited Poker UI"
    participant LocalDB as "SQLite + MMKV"
    participant SyncEngine as "Sync & Conflict Resolver"
    participant CloudAPI as "iCloud / Play Games v2"

    Note over Player,LocalDB: Fase 1 - Primeiro Boot como Convidado (Zero Auth)
    Player->>AppUI: Abre o app pela primeira vez
    AppUI->>LocalDB: Verifica player_profile e MMKV
    LocalDB-->>AppUI: Perfil inexistente
    AppUI->>LocalDB: Cria UUID local + username (ex: bubbly_cosmos) + tema Abyss + 1000 chips
    AppUI-->>Player: Entra direto no app (sem tela de login)

    Note over Player,CloudAPI: Fase 2 - Vinculacao Opcional em Settings -> Account
    Player->>AppUI: Acessa Settings -> Account e toca Link Cloud Account
    AppUI->>SyncEngine: Inicia vinculacao nativa (iOS Game Center / Android Play Games)
    SyncEngine->>CloudAPI: Autentica jogador da plataforma silenciosamente
    alt Conta da plataforma disponivel
        CloudAPI-->>SyncEngine: Retorna cloudPlayerId e busca CloudSavePayload existente
        alt Save remoto encontrado na nuvem
            CloudAPI-->>SyncEngine: Entrega CloudSavePayload remoto
            SyncEngine->>LocalDB: Carrega PlayerProfile, inventarios e conquistas locais
            SyncEngine->>SyncEngine: Executa Merge Deterministico offline-first
            SyncEngine->>LocalDB: Grava estado unificado + tx em wallet_transactions
            SyncEngine->>CloudAPI: Envia novo CloudSavePayload com syncCounter + 1
            CloudAPI-->>AppUI: Sincronizacao concluida
        else Primeiro save desta conta na nuvem
            SyncEngine->>LocalDB: Empacota estado local atual em CloudSavePayload
            SyncEngine->>CloudAPI: Cria registro inicial na nuvem
            CloudAPI-->>AppUI: Conta vinculada e salva
        end
    else Jogador cancelou ou SO sem conta ativa
        CloudAPI-->>SyncEngine: Cancelado / indisponivel
        SyncEngine-->>AppUI: Mantem modo local guest sem bloqueio
    end

    Note over Player,CloudAPI: Fase 3 - Sincronizacao Continua em Segundo Plano
    Player->>AppUI: Conclui sessao ou resgata recompensa offline
    AppUI->>LocalDB: Atualiza SQLite e incrementa syncCounter
    opt Conexao restaurada e account vinculada
        SyncEngine->>CloudAPI: Pull remoto -> Merge se necessario -> Push payload atualizado
    end
```

### 5.2 Estratégia de Resolução de Conflitos Offline-First (Merge Determinístico)

Como um jogador vinculado pode jogar offline no iPad durante um voo e também abrir uma sessão no iPhone no mesmo dia, o `conflictResolver.ts` aplica **regras semânticas por campo** (inspiradas em CRDTs orientados a estado) para impedir perda de desbloqueios ou multiplicação indevida de saldo:

| Campo / Entidade | Estratégia de Merge (`local` vs `remote`) | Justificativa Anti-Rollback e Anti-Exploit |
| :--- | :--- | :--- |
| **`unlockedCosmeticIds`** (`Faces`, `Backs`, `Themes`, `Chips`) | **União de Conjuntos (`Set Union`)** | Um cosmético desbloqueado em qualquer aparelho nunca deve ser perdido. |
| **`unlockedAchievementCodes` & `claimedAchievementCodes`** | **União de Conjuntos (`Set Union`)** | Conquistas alcançadas em sessões paralelas offline se preservam nos dois dispositivos. |
| **`xp`, `level` e `seasonXp`** | **`max(local, remote)`** | Experiência e nível da `Season` são monotônicos crescentes; evita regressão visual. |
| **`stats.biggestPot` & `stats.bestStreak`** | **`max(local, remote)`** | Recordes absolutos preservam sempre o melhor marco atingido. |
| **`stats.bestHand`** | **Comparação pelo `HandEvaluator` (`maxRank`)** | Mantém a melhor mão absoluta (ex: `Full House` vence `Flush`). |
| **`stats.handsPlayed`, `wins`, `tournamentsWon`** | **`max` quando `sourceDeviceId` igual; ou `max + delta` rastreado via `syncCounter` base** | Evita subcontagem sem multiplicar contadores no mesmo aparelho. |
| **`economyMarkers`** (`lastFreeRefillAt`, `lastDailyBonusAt`, `lastWheelSpinAt`) | **`max(local, remote)`** | Impede resgatar o bônus diário ou giro gratuito da `Wheel` duas vezes trocando de aparelho. |
| **`chipBalance`** (Saldo de `Play Money`) | **Regra de Precedência por `(syncCounter, updatedAt)` + Proteção de Fresh Install** | Explicada em detalhe abaixo para evitar *rollback* ou *glitch* de duplicação de fichas. |

#### Regra Detalhada para `chipBalance` (Prevenção de Duplicação e Rollback)
1. **Caso A — Novo aparelho (*Fresh Install*):** O dispositivo local tem `handsPlayed === 0` e apenas o saldo inicial padrão. Ao vincular pela primeira vez a um `CloudSavePayload` existente, **o saldo remoto prevalece integralmente** (`remote.chipBalance`), evitando somar o saldo inicial de convidado ao saldo já existente na nuvem.
2. **Caso B — Avanço linear (sem fork offline):** Se `remote.syncCounter > local.syncCounter` e o dispositivo local não realizou nenhuma alteração desde o último sync (`localDirty === false`), adota-se `remote.chipBalance`. Se apenas o dispositivo local avançou (`local.syncCounter > remote.syncCounter`), envia-se o local.
3. **Caso C — Divergência paralela offline (dois dispositivos jogaram offline antes de sincronizar):**
   - A precedência do saldo da mesa pertence ao estado de **maior `syncCounter`** (desempate por `updatedAt` UTC mais recente).
   - Se a diferença for de **recompensas exclusivas ainda não contabilizadas** (ex: uma conquista desbloqueada no aparelho secundário cujo resgate ocorreu naquela sessão offline e ainda não existia no conjunto `claimedAchievementCodes` do vencedor), o `conflictResolver` credita o valor exato dessa recompensa única e registra uma entrada auditável `cloud_merge_adjustment` no SQLite (`wallet_transactions`), garantindo saldo íntegro e rastreável.

---

## 6. Performance, Memória e Responsividade (Portrait + Landscape)

### 6.1 Renderização a 60/120fps Sem Re-render da Árvore React

A mesa de poker precisa responder instantaneamente ao polegar do usuário mesmo enquanto 5 bots calculam ações ou o SQLite persiste um snapshot.

1. **Isolamento no UI Thread (Worklets + `SharedValue`):**
   - **Gesture Bet Slider:** O arrasto vertical/horizontal do slider de apostas utiliza `Gesture.Pan()` conectado diretamente a `sliderProgress = useSharedValue(0)`. A barra preenchida e o *knob* animam via `useAnimatedStyle` exclusivamente com `transform: [{ translateY }]` / `scale`.
   - **Atualização do rótulo de aposta sem re-render da mesa:** O texto numérico do botão (`Raise 2,500`) fica encapsulado em um subcomponente folha (`BetAmountLabel`) usando `AnimatedText` ou atualizando via `runOnJS` **apenas quando o degrau quantizado (step) muda** (ex: múltiplos de Big Blind ou *detents* magnéticos em `1/2 Pot`, `Pot`, `All-In`), disparando simultaneamente `Haptics.selectionAsync()` no mesmo frame.
   - **Cartas e Fichas:** Cada `PlayingCard` anima `translateX`, `translateY`, `scale` e `rotateY` via propriedades compositadas de GPU (`transform` e `opacity`). É **proibido** animar `width`, `height`, `top`, `left`, `margin`, `elevation` (Android) ou `BlurView.intensity`.
2. **Suporte a 120fps em Telas ProMotion (iOS) e Alta Taxa de Atualização (Android):**
   - `app.config.ts` configura `CADisableMinimumFrameDurationOnPhone: true` no `Info.plist` do iOS, liberando o orçamento de **8.33 ms por frame** em iPhones ProMotion (e 16.66 ms em telas 60Hz).
3. **Degradação Graciosa (`Reduce Motion`):**
   - `useUiStore` mantém `isReduceMotionEnabled` sincronizado com `AccessibilityInfo.isReduceMotionEnabled()`. Animações do Reanimated usam `reduceMotion: ReduceMotion.System`, substituindo vôos longos de cartas e flips 3D por fades de 120 ms sem movimento espacial.
4. **Seletores Granulares no Zustand:**
   - `SeatPod` inscreve-se exclusivamente em `useTableStore(s => s.seats[seatIndex])` com comparação rasa (`useShallow`), impedindo que a mudança do jogador atuante re-renderize assentos inativos, `CommunityBoard` ou menus de fundo.

### 6.2 Pipeline de Pré-carregamento no Splash (`SplashOrchestrator`)

Para garantir um *cold start* rápido e eliminar travamentos na primeira mão:
1. O `expo-splash-screen` permanece ativo (`SplashScreen.preventAutoHideAsync()`).
2. Em paralelo (`Promise.all`), antes de liberar a primeira tela:
   - **Leitura síncrona MMKV:** Carrega tema ativo (ex: `Abyss`), configurações de áudio/hápticos e estado de `Privacy`.
   - **Fontes:** Carrega família tipográfica com suporte a `tabular-nums` (`fontVariant: ['tabular-nums']`) para alinhar stacks, blinds e contadores sem salto horizontal.
   - **SQLite & Integridade:** Abre o banco em modo `WAL`, executa migrations pendentes e verifica se há um `match_snapshot` ativo para exibir o card de retomada rápida na `HomeScreen`.
   - **Audio Pool (`expo-av`):** Pré-carrega em memória os arquivos curtos (`deal`, `flip`, `chip_single`, `chip_stack`, `check_tap`, `fold_whoosh`, `win_chime`, `wheel_tick`). Para sons rápidos repetidos (como distribuir 12 cartas em uma mesa `6-max`), um pool circular de 4 instâncias por efeito evita corte de áudio ou alocação em tempo de jogo.
3. Após o término (meta `< 1.5s` em dispositivos intermediários), o Splash realiza *fade-out* suave revelando a interface já estilizada no tema ativo.

### 6.3 Layout Engine Responsivo (Portrait Primário + Landscape)

A tela da mesa não usa coordenadas fixas em pixels; um motor geométrico puro (`src/theme/responsiveLayout.ts`) calcula dinamicamente as áreas a partir de `useWindowDimensions()` e `useSafeAreaInsets()`:

| Classe de Viewport | Critério | Posição da Barra de Ações (`ActionBar`) | Geometria da Mesa (`2-max` a `6-max`) |
| :--- | :--- | :--- | :--- |
| **`compactPortrait`** / **`regularPortrait`** | `height > width` (Celulares — **Padrão**) | **Terço inferior (*Thumb Zone*)**: botões `Fold`, `Check/Call`, `Raise` + slider vertical/horizontal de fácil alcance com uma mão. | Elipse vertical (`ry > rx`); assento humano (`Seat 0`) sempre centralizado na base acima da barra de ações; bots distribuídos em arco superior/lateral conforme `maxSeats` (`2..6`). |
| **`tabletPortrait`** | `height > width` e `width >= 700` | Dock inferior centralizado com largura máxima limitada (`maxWidth: 520dp`) para ergonomia dos polegares. | Elipse proporcional ampliada com folga central para `CommunityBoard` e pote. |
| **`compactLandscape`** / **`wideLandscape`** | `width > height` (Celular deitado / Tablet) | **Coluna/Dock lateral direito** (ou esquerdo configurável) fora do eixo central do feltro, mantendo `CommunityBoard` visível sem compressão vertical. | Elipse horizontal (`rx > ry`); `Seat 0` centrado na borda inferior; até 5 oponentes distribuídos ao longo dos flancos esquerdo, superior e direito. |

- **Regra de Área Útil:** Todas as medidas respeitam `SafeAreaInsets` (Dynamic Island, Notch, barra gestual inferior) e garantem alvos táteis mínimos de **44×44 pt (iOS) / 48×48 dp (Android)** em todos os botões de ação e nos 8 blocos da grade **2×4** do Menu Hub (`Rewards`, `Wheel`, `Faces`, `Backs`, `Themes`, `Chips`, `Membership`, `Settings`).

---

## 7. Estratégia de Testes e Observabilidade Local

### 7.1 Pirâmide de Testes Automatizados

```mermaid
flowchart TD
    E2E["4. E2E Mobile (Maestro): Fluxos Portrait & Landscape, Snapshots e 8 Temas"]
    Int["3. Integracao & Recovery (Vitest + RNTL): SQLite WAL, Wallet Ledger, Snapshot Recovery"]
    MC["2. Monte Carlo AI Harness (Vitest / Node): 100k+ Maos, Winrates e Sizing das 6 IAs"]
    Unit["1. Unit & Property-Based (Vitest): Hand Evaluator 7 Cartas, Side Pots, Regras NL Hold'em"]

    Unit --> MC
    MC --> Int
    Int --> E2E
```

1. **Camada 1 — Testes Unitários da Poker Engine e Economia (`Vitest`):**
   - **Avaliador de 7 cartas:** Validação exaustiva contra casos clássicos e empates (ex: *kickers* de `Two Pair`, *board plays*, `Straight` A-2-3-4-5 vs 10-J-Q-K-A, `Straight Flush` vs `Royal Flush`).
   - **Side Pots & All-In:** Cenários com 3+ jogadores *all-in* com stacks diferentes, devolução de aposta não paga (*uncalled bet*), distribuição de *odd chip* ao jogador mais próximo à esquerda do *Button*.
   - **Regras de Heads-Up (`2-max`) vs Ring (`3-max` a `6-max`):** Garantia de que em `2-max` o *Button* é o *Small Blind* e age primeiro no pré-flop e por último no pós-flop.
   - **Integridade do Ledger:** Garante que nenhuma operação gera `chip_balance < 0` ou divergência entre `balance_after` e o somatório de `wallet_transactions`.
2. **Camada 2 — Monte Carlo AI Winrate & Sanity Harness (`Vitest` / Script Node):**
   - Simula **100.000+ mãos** em segundos (sem UI) cruzando as 6 dificuldades (`Rookie`, `Casual`, `Regular`, `Shark`, `Pro`, `Master`) em mesas `2-max` e `6-max`.
   - Asserções estatísticas obrigatórias em CI:
     - Monotonicidade de força: *bb/100* médio `Master > Pro > Shark > Regular > Casual > Rookie` quando enfrentam um pool de baseline comum.
     - Frequências de VPIP / PFR / Aggression Factor dentro dos intervalos projetados para cada persona.
     - Zero loops infinitos de *min-raise* e tempo médio de decisão da IA `< 2 ms` de CPU por ação.
3. **Camada 3 — Testes de Integração, Snapshot Recovery e UI (`Vitest` + `RNTL`):**
   - **Snapshot Recovery Tests:** Simula fechamento abrupto em cada estado crítico (`preflop` antes da ação do humano, meio do `turn`, durante `all-in` runout antes do `showdown`, transição de nível de blinds em `Tournament`), recarrega do `match_snapshot` no SQLite em memória/teste e verifica que a engine retoma exatamente o mesmo estado, hash de integridade e desfecho determinístico.
   - **Componentes & Acessibilidade (RNTL):** Valida renderização dos **8 temas canônicos**, bloqueio visual e badge `"Coming soon!"` para *Omaha (PLO)*, *Short Deck*, *Spin & Go*, *Private Tables* e *Online Multiplayer*, ausência de chat na mesa e respeito a `isReduceMotionEnabled`.
4. **Camada 4 — E2E Mobile (`Maestro`):**
   - Fluxos executados em iOS Simulator e Android Emulator nas orientações **Portrait** e **Landscape**:
     - Primeiro boot como convidado (`bubbly_cosmos`) → entrada direta em `Kitchen Table` (`5/10`, Min `200`, `Rookie`) → jogar mão completa até *Showdown*.
     - Fluxo de `Tournament` (Sit & Go offline) com troca de orientação durante a mão.
     - Menu Hub `2x4`: abrir `Themes` e trocar de `Abyss` para `Ember`; abrir `Wheel` / `Rewards`.
     - Teste de resiliência: matar o app no meio da mão (`stopApp`), reabrir e confirmar retomada exata via `match_snapshot`.

### 7.2 Observabilidade Local e Telemetria Privacy-First

Como o Suited Poker opera offline-first sem contas tradicionais, a observabilidade é minimalista, anônima e controlável pelo jogador:

- **Crash Reporting (`@sentry/react-native`):**
  - Captura apenas exceções JavaScript não tratadas, falhas nativas (iOS/Android), erros de integridade de `match_snapshot` ou anomalias no `wallet_transactions`.
  - **Ring Buffer Local de Breadcrumbs:** Mantém apenas as últimas 40 transições estruturadas em memória (ex: `screen=GameTable`, `mode=cash`, `room=velvet_lounge`, `street=turn`, `action=raise`) para depuração pós-crash. **Nunca** registra cartas privadas de mãos anteriores, nomes pessoais reais ou IP do usuário (`sendDefaultPii: false`).
- **Controle de Privacidade (`Settings -> Privacy`):**
  - O usuário pode desativar `Share Crash Reports & Diagnostics` a qualquer momento (salvo em `MMKV: settings.privacyDiagnosticsOptIn`).
  - Quando desativado, o cliente descarta eventos no hook `beforeSend` e não envia nenhum pacote de diagnóstico para fora do dispositivo.
- **Conformidade de Anúncios (Opt-In Apenas):**
  - Integração com `react-native-google-mobile-ads` respeita o consentimento regional (UMP / ATT no iOS). Caso o jogador recuse rastreamento personalizado, os *Rewarded Ads* continuam funcionando em modo **não personalizado**, sem bloquear o jogo offline nem as recompensas gratuitas básicas.
