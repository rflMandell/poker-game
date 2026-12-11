# 03 — Inteligência Artificial dos Bots e Progressão (`Suited Poker`)

> **Documento Técnico de Referência** | Projeto: **Suited Poker**  
> Escopo: **IA 100% Offline**, **6 Níveis de Dificuldade (`Journey`)**, **Arquétipos de Personalidade**, **Pipeline Pré/Pós-Flop + ICM-lite**, **Humanização de Ritmo** e **Validação por Simulação (100k Mãos)**.

---

## 1. Arquitetura da IA 100% Offline

A inteligência artificial do **Suited Poker** (`src/ai/`, modularizada em `profiles.ts`, `preflopRanges.ts`, `postflopEvaluator.ts`, `betSizing.ts`, `decisionEngine.ts` e `humanizer.ts`) foi projetada para rodar integralmente no dispositivo do usuário (iOS e Android, em TypeScript puro na engine), sem dependência de servidores, APIs de LLM ou conexão com a internet.

### 1.1 Pilares Arquiteturais

1. **Isolamento Estrito de Informação (*Zero Cheating*)**:
   - A IA nunca lê a instância completa do `TableState`. Antes de cada decisão de bot, a engine projeta uma visão sanitizada **`BotObservationView`**, contendo exclusivamente as informações públicas da mesa + as 2 *hole cards* do próprio bot.
   - O baralho embaralhado restante e as cartas fechadas do jogador humano (e dos outros bots) **não existem** dentro de `BotObservationView`.
2. **Execução Pura e Reproduzível (`SeededRng` opcional)**:
   - Toda aleatoriedade usada em estratégias mistas (*mixed strategies*), escolha de blefes, *jitter* de tempo e variação de sizing passa pela mesma interface `RngProvider`.
   - Em partidas reais, injeta-se `CryptoRng` (CSPRNG); em testes automatizados e simulações de balanceamento, injeta-se `SeededRng`, tornando qualquer mão 100% reproduzível.
3. **Orçamento de Performance Mobile (`< 5 ms` por decisão)**:
   - O cálculo de força de mão, textura do board, outs e decisão probabilística usa heurísticas vetorizadas e tabelas pré-computadas (sem buscas Monte Carlo pesadas a cada turno na thread de UI), garantindo fluidez a `60/120 fps` no React Native.
4. **Integração com a Progressão (`Journey`, `Season`, `Missions & Achievements`)**:
   - A progressão do jogador através das 6 salas canônicas da `Journey` apresenta uma curva natural de aprendizado: de bots recreativos na `Kitchen Table` até oponentes equilibrados e agressivos na `Monte Carlo Private`.

---

## 2. Matriz Completa dos 6 Níveis de Dificuldade (`Journey`)

As 6 dificuldades de IA correspondem diretamente às **6 salas canônicas** acessíveis na tela **`Journey`** (junto com **`Season`** e **`Missions & Achievements`**):

```mermaid
flowchart LR
    R1["1. Kitchen Table (5/10 | Min 200 | Rookie)"] --> R2["2. Neighborhood Game (25/50 | Min 1,000 | Casual)"]
    R2 --> R3["3. Downtown Cardroom (100/200 | Min 5,000 | Regular)"]
    R3 --> R4["4. Velvet Lounge (500/1,000 | Min 25,000 | Shark)"]
    R4 --> R5["5. High Roller Suite (2,500/5,000 | Min 150,000 | Pro)"]
    R5 --> R6["6. Monte Carlo Private (25,000/50,000 | Min 1,500,000 | Master)"]
```

### 2.1 Parâmetros Numéricos por Nível (Referência Base `6-max`)

Os valores abaixo representam a linha de base (*baseline*) de uma mesa **`6-max`** antes da modulação individual pelo **arquétipo** de cada bot:

| Sala (`Journey`) | Blinds | `Min Buy-in` | IA (`Tier`) | `VPIP` Alvo | `PFR` Alvo | `3-Bet` % | `C-Bet` Flop % | Blefe / Semi-Blefe % | `Position Awareness` | `Pot Odds / Equity` | `Trap / Slowplay` | `Erro / Tilt Simulado` |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Kitchen Table` | `5/10` | `200` | **`Rookie`** | `42%` (`36–52%`) | `9%` (`6–14%`) | `2.5%` | `35%` | `5%` | `0.10` | `0.15` | `5%` | `28%` |
| `Neighborhood Game` | `25/50` | `1,000` | **`Casual`** | `34%` (`28–40%`) | `15%` (`11–19%`) | `4.5%` | `48%` | `12%` | `0.35` | `0.40` | `8%` | `16%` |
| `Downtown Cardroom` | `100/200` | `5,000` | **`Regular`** | `25%` (`21–29%`) | `19%` (`15–23%`) | `7.0%` | `62%` | `20%` | `0.65` | `0.70` | `12%` | `7%` |
| `Velvet Lounge` | `500/1,000` | `25,000` | **`Shark`** | `24%` (`20–27%`) | `20%` (`17–24%`) | `9.0%` | `65%` | `27%` | `0.85` | `0.90` | `16%` | `3%` |
| `High Roller Suite` | `2,500/5,000` | `150,000` | **`Pro`** | `24%` (`21–27%`) | `21%` (`18–24%`) | `10.5%` | `60%` | `32%` | `0.95` | `0.96` | `18%` | `1%` |
| `Monte Carlo Private` | `25,000/50,000` | `1,500,000` | **`Master`** | `25%` (`22–28%`) | `22%` (`19–25%`) | `11.5%` | `58%` | `35%` | `1.00` | `1.00` | `20%` | `0.5%` |

#### Leitura Estratégica dos Parâmetros
- **Gap `VPIP - PFR`**: em `Rookie` (`33` pontos percentuais de diferença), os bots entram de *limp* excessivo e pagam raises fora de posição com mãos dominadas. Em `Master` (`3` pontos percentuais), quase toda entrada voluntária pré-flop ocorre por meio de *Raise* ou *3-Bet* (exceto *BB defends* e raros *SB completes*).
- **C-Bet Seletiva**: cresce até `Shark` (`65%`) e ajusta-se levemente para baixo em `Pro`/`Master` (`58–60%`), pois níveis mais altos aplicam mais *check-back* estratégico com mãos de valor médio ou quando o board favorece o range do defensor (*Big Blind*).
- **Trap / Slowplay**: bots `Rookie` raramente escondem mãos fortes por estratégia (às vezes dão apenas min-call por passividade); bots `Shark`/`Pro`/`Master` aplicam *slowplay* (`16–20%`) com trincas/full houses em boards secos (`K-7-2 rainbow`) para proteger o range de check e induzir blefes.

### 2.2 Escala Automática por Tamanho da Mesa (`2-max` a `6-max`)

Como o jogador pode selecionar mesas de **2 a 6 jogadores**, os thresholds de força pré-flop adaptam-se dinamicamente para evitar bots excessivamente passivos em mesas *short-handed* ou *Heads-Up*:

| Jogadores Ativos na Mão | Multiplicador sobre `VPIP` Alvo | Multiplicador sobre `PFR` / `3-Bet` | Comportamento Esperado |
| :---: | :---: | :---: | :--- |
| **`6` (`6-max`)** | `1.00×` | `1.00×` | Linha de base da tabela acima |
| **`5` (`5-max`)** | `1.12×` | `1.12×` | Elimina posição `UTG` completa |
| **`4` (`4-max`)** | `1.28×` | `1.25×` | Ação rápida a partir do `CO` |
| **`3` (`3-max`)** | `1.55×` | `1.50×` | Disputa intensa `BTN` vs blinds |
| **`2` (`Heads-Up`)** | `2.35×` *(teto `78%`)* | `2.20×` *(teto `62%`)* | `BTN (SB)` abre ~`60–75%` em níveis médios/altos; `BB` defende amplo |

---

## 3. Arquétipos de Personalidade e Perfis Casuais dos Bots

Para que cada mesa pareça viva e possua dinâmicas distintas (mesmo dentro da mesma sala), cada bot instanciado na mesa recebe um **Arquétipo de Personalidade** que aplica deltas sobre o perfil base do nível da sala.

### 3.1 Os 6 Arquétipos Comportamentais

| Arquétipo | Apelido Poker | Modificador `VPIP` | Modificador `PFR` | Modificador `Blefe` | Modificador `Call Tendency` | Descrição de Comportamento |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`Tight-Passive`** | *Rock / Nit* | `-7%` | `-5%` | `-10%` | `-12%` | Só joga mãos premium; raramente blefa; desiste rápido sob pressão pós-flop. |
| **`Loose-Passive`** | *Calling Station* | `+14%` | `-6%` | `-8%` | `+22%` | Entra em muitos potes de limp/call; persegue draws ruins; difícil de blefar. |
| **`Tight-Aggressive`** | *TAG* | `-2%` | `+2%` | `+0%` | `-4%` | Seletivo pré-flop e firme no pós-flop; base sólida e disciplinada. |
| **`Loose-Aggressive`** | *LAG* | `+7%` | `+7%` | `+10%` | `+3%` | Range amplo, pressão multi-street, 3-bets leves e semi-blefes agressivos. |
| **`Maniac`** | *Wildcard* | `+18%` | `+14%` | `+20%` | `+8%` | Hiper-agressivo, overbets frequentes e 3-bets especulativas; cria potes grandes. |
| **`Balanced`** | *GTO-lite* | `+0%` | `+1%` | `+3%` | `+0%` | Mistura equilibrada de valor e blefes conforme odds; protege range de check. |

### 3.2 Distribuição de Arquétipos por Sala (`Journey`)

Ao preencher os `1` a `5` assentos de oponentes numa mesa, o gerador sorteia arquétipos de acordo com os pesos da sala (evitando dois `Maniac` simultâneos na mesma mesa):

| Nível da Sala | `Loose-Passive` | `Tight-Passive` | `TAG` | `LAG` | `Maniac` | `Balanced` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `Rookie` (`Kitchen Table`) | `45%` | `30%` | `10%` | `5%` | `10%` | `0%` |
| `Casual` (`Neighborhood Game`) | `30%` | `25%` | `25%` | `10%` | `10%` | `0%` |
| `Regular` (`Downtown Cardroom`) | `10%` | `15%` | `40%` | `20%` | `5%` | `10%` |
| `Shark` (`Velvet Lounge`) | `0%` | `10%` | `35%` | `30%` | `5%` | `20%` |
| `Pro` (`High Roller Suite`) | `0%` | `5%` | `25%` | `30%` | `5%` | `35%` |
| `Master` (`Monte Carlo Private`) | `0%` | `0%` | `20%` | `30%` | `0%` | `50%` |

### 3.3 Catálogo de Perfis de Bots no Estilo Minimalista do *Suited Poker*

Seguindo a estética minimalista *dark mode* inspirada no *Offsuit Blackjack* — e alinhado ao formato de usernames gerados para convidados como `bubbly_cosmos` — os bots possuem identificadores curtos, limpos e casuais (sem avatares poluidores e **sem chat ou emojis na mesa**). Cada perfil tem uma cor de acento sutil compatível com os 8 temas canônicos (`Black`, `Abyss`, `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`):

| Bot ID | Username na Mesa | Arquétipo Preferido | Faixa de Salas | Nota de Estilo / Assinatura |
| :--- | :--- | :--- | :--- | :--- |
| `bot_01` | `sunny_jack` | `Loose-Passive` | `Kitchen Table` – `Neighborhood` | Paga barato esperando acertar o Flop |
| `bot_02` | `quiet_clover` | `Tight-Passive` | `Kitchen Table` – `Downtown` | Aguarda pares altos e cartas do mesmo naipe |
| `bot_03` | `dusty_penny` | `Loose-Passive` | `Kitchen Table` – `Neighborhood` | Curioso no Showdown, odeia largar pares |
| `bot_04` | `amber_spark` | `Maniac` | `Kitchen Table` – `Velvet Lounge` | Gosta de apostas ousadas no Turn |
| `bot_05` | `mellow_ace` | `Tight-Passive` | `Neighborhood` – `Downtown` | Disciplinado, evita confusão sem topo do board |
| `bot_06` | `brisk_otter` | `TAG` | `Neighborhood` – `Velvet Lounge` | Agressão limpa quando tem iniciativa |
| `bot_07` | `calm_river` | `Balanced` | `Downtown` – `Monte Carlo` | Frio nas decisões difíceis de River |
| `bot_08` | `velvet_fox` | `LAG` | `Downtown` – `Monte Carlo` | Pressão constante em posição (`CO`/`BTN`) |
| `bot_09` | `cobalt_king` | `TAG` | `Downtown` – `High Roller` | 3-bets lineares fortes fora de posição |
| `bot_10` | `lunar_drift` | `Balanced` | `Velvet Lounge` – `Monte Carlo` | Protege seu check com armadilhas sutis |
| `bot_11` | `sharp_queen` | `LAG` | `Velvet Lounge` – `Monte Carlo` | Explora C-bets fracas com check-raises |
| `bot_12` | `onyx_pulse` | `Balanced` | `High Roller` – `Monte Carlo` | Sizing polarizado em boards conectados |
| `bot_13` | `silver_tide` | `TAG` | `High Roller` – `Monte Carlo` | Folds disciplinados em spots de ICM |
| `bot_14` | `crimson_mint` | `LAG` | `High Roller` – `Monte Carlo` | Barreling agressivo em *scare cards* |
| `bot_15` | `ivory_knight` | `Balanced` | `Monte Carlo Private` | Adaptação quase zero-erro em potes 3-bet |
| `bot_16` | `midnight_ace` | `Balanced` | `Monte Carlo Private` | Especialista em Heads-Up e reta final de SNG |

---

## 4. Pipeline de Decisão da IA

Toda decisão de bot segue um pipeline unificado que separa claramente a avaliação **Pré-Flop** (baseada em força de mão inicial, posição e histórico de apostas) da avaliação **Pós-Flop** (baseada em *Made Hand Tier*, *Draw Outs*, *Board Texture* e *Pot Odds*), aplicando uma camada de **ICM-lite** quando o formato for `Tournaments` (Sit & Go).

### 4.1 Diagrama Completo do Pipeline (`flowchart TD`)

```mermaid
flowchart TD
    Start["Receber BotObservationView (Estado Filtrado)"] --> CheckMode{"Modo Sit and Go (Tournament)?"}

    CheckMode -->|"Sim (Sit and Go)"| CalcICM["Calcular stackBB, M-Ratio e Bubble Factor"]
    CheckMode -->|"Nao (Cash Game)"| CheckStreet{"Qual a Street Atual?"}
    CalcICM --> CheckPushFold{"PREFLOP e stackBB <= 12 BB?"}

    CheckPushFold -->|"Sim (Zona Push/Fold)"| PushFold["Aplicar Tabela Nash-lite Push/Fold + Bubble Factor"]
    CheckPushFold -->|"Nao (Jogo Profundo)"| CheckStreet

    CheckStreet -->|"PREFLOP"| PreScore["Pontuar Mao Inicial (169 maos Chen/Sklansky)"]
    PreScore --> PrePos["Ajustar por Posicao, Mesa (2-6) e Position Awareness"]
    PrePos --> PreAction["Avaliar Acao Previa (Unopened, Limpers, Raise, 3-Bet)"]
    PreAction --> PreDec["Selecionar Acao Pre-Flop e Bet Sizing"]

    CheckStreet -->|"FLOP, TURN ou RIVER"| PostMade["Classificar MadeHandTier (0 a 5)"]
    PostMade --> PostDraw["Contar Draw Outs (Regra do 2 e 4)"]
    PostDraw --> PostTex["Analisar BoardTexture (Wetness, Paired, Monotone)"]
    PostTex --> PostOdds["Comparar Pot Odds vs Equidade + Implied Odds"]
    PostOdds --> PostDec["Decidir Value Bet, C-Bet, Semi-Bluff, Call, Check ou Fold"]

    PushFold --> Humanize
    PreDec --> ErrorLayer["Aplicar Camada Erro Humano / Tilt (conforme Tier)"]
    PostDec --> ErrorLayer

    ErrorLayer --> Clamp["Validar e Clamping em LegalActionBounds"]
    Clamp --> Humanize["Calcular Think Time Natural (Normal vs Fast)"]
    Humanize --> Emit["Retornar BotDecision (Command + DelayMs)"]
```

---

### 4.2 Estágio 1 — Pipeline Pré-Flop

#### A. Tabela de Força Inicial (`0..100`)
As $\frac{52 \times 51}{2} = 1,326$ combinações se reduzem a **169 mãos canônicas** (`AA..22`, `AKs..32s`, `AKo..32o`). A pontuação base (`handStrength`, `0..100`) combina a **Fórmula de Chen** com ajustes modernos de *playability* para `6-max` e `Heads-Up`:
- **Pares de mão (`Pocket Pairs`)**: `AA = 100`, `KK = 96`, `QQ = 92`, `JJ = 86`, `TT = 80`, ..., `22 = 42`.
- **Broadways & Suited Aces**: `AKs = 91`, `AKo = 85`, `AQs = 84`, `AJs = 78`, `KQs = 79`, `A5s = 66` (bônus por bloqueador de Ás + potencial de *wheel* + *nut flush draw*).
- **Suited Connectors**: `JTs = 72`, `T9s = 67`, `98s = 63`, `87s = 59`, `76s = 55`.
- **Lixo desconexo (*Trash*)**: `72o = 4`, `83o = 6`, `92o = 8`.

#### B. Ajuste por Posição, Tamanho da Mesa e `Position Awareness`
Calcula-se o fator posicional `posFactor` $\in [-1.0, +1.0]$ (negativo em `UTG`, neutro em `HJ`, positivo em `CO` e máximo no `BTN`; em `Heads-Up`, o `BTN/SB` recebe bônus máximo de abertura).
- O quanto o bot aproveita essa vantagem depende do parâmetro **`positionAwareness`** do nível da sala:
  - Em `Rookie` (`0.10`), o bot abre quase os mesmos ranges no `UTG` e no `BTN`.
  - Em `Master` (`1.00`), o bot abre ~`15%` no `UTG` (6-max) e expande até ~`44%` no `BTN` (e ~`72%` em `Heads-Up`).

#### C. Resposta à Ação Prévia e *Sizing* Pré-Flop
1. **`Unopened Pot` (ninguém aumentou antes)**:
   - Se `score >= openThreshold`: **`"Raise"`** (Open Raise).
     - `Rookie`/`Casual`: ocasionalmente optam por **Limp (`"Call"` de 1 BB)** quando a mão está na borda inferior do range (`gap VPIP-PFR`).
     - Sizing padrão de Open Raise:
       - `Rookie`/`Casual`: `3.0 × BB` a `4.0 × BB` (mais variância).
       - `Regular` a `Master`: `2.2 × BB` a `2.5 × BB` em `CO`/`BTN`; `2.5 × BB` a `3.0 × BB` em `EP` ou `SB` vs `BB`.
2. **`Facing Limpers` (um ou mais limpers sem raise)**:
   - Bots `Regular` a `Master` aplicam **Iso-Raise**: `3.0 × BB + (1 × BB × numLimpers)` com o topo e centro do range; bots `Loose-Passive` tendem a dar *over-limp*.
3. **`Facing Single Raise`**:
   - Avalia força contra o range estimado do agressor por posição (`UTG` exige mão mais forte que `BTN`).
   - Decide entre **`"Raise"` (`3-Bet`)** (`3.0×` em posição, `3.8×` fora de posição), **`"Call"`** (priorizando pares pequenos/médios e *suited connectors* com *implied odds*, além de defesa correta do `BB` pelo desconto de preço) ou **`"Fold"`**.
4. **`Facing 3-Bet / 4-Bet`**:
   - Comprime o range drasticamente; `3-Bet` blefes desistem com alta frequência; mãos premium (`QQ+`, `AK`) partem para **`"Raise"` (`4-Bet` / `"All-In"`)** ou `Call` em posição (`Regular` a `Master` misturam `AA`/`KK` em slow-call ocasionais em posição).

---

### 4.3 Estágio 2 — Pipeline Pós-Flop (`Flop`, `Turn`, `River`)

#### A. Classificação da Mão Feita (`MadeHandTier`)
Diferente de apenas olhar a categoria absoluta do avaliador (ex: um par no board pode ser "One Pair" sem valor real se você segura `K-Q` num board `A-A-7-4-2`), a IA classifica a mão relativamente ao board:

| Tier | Nome | Exemplos Típicos |
| :---: | :--- | :--- |
| **`0`** | `AIR` | Apenas High Card (sem par na mão nem conectado ao board) |
| **`1`** | `WEAK_PAIR` | Bottom pair, underpair menor que o board, ou par formado só pelo board |
| **`2`** | `MEDIUM_PAIR` | Middle pair ou Top Pair com kicker fraco (`Q-4` em board `Q-9-2`) |
| **`3`** | `STRONG_TOP_PAIR` | Top Pair Good/Top Kicker (`AK` em `A-8-3`), Overpair (`JJ` em `9-6-2`) |
| **`4`** | `TWO_PAIR_OR_TRIPS` | Dois pares usando pelo menos 1 carta da mão, ou Trinca / Set |
| **`5`** | `MONSTER` | `Straight`, `Flush`, `Full House`, `Four of a Kind`, `Straight Flush`, `Royal Flush` |

*Regra de degradação contextual*: se existem 4 cartas do mesmo naipe no board (*4-flush*) ou 4 cartas conectadas (*4-straight*) e o bot não possui a carta correspondente, `Tier 3` e `Tier 4` sofrem penalidade de segurança (`effectiveTier - 1` ou `- 2`).

#### B. Detector de Potencial de Melhora (`DrawProfile` e Regra do 2 e 4)
No `Flop` e no `Turn`, caso a mão ainda não seja `Tier 5`, a IA conta os **Outs limpos** (*Clean Outs*):
- **Flush Draw (9 outs)**: 4 cartas do mesmo naipe (`+0` se já tiver feito).
- **OESD — *Open-Ended Straight Draw* (8 outs)**: sequência aberta nas duas pontas (ex: `7-8` em `9-T-2`).
- **Gutshot (4 outs)**: sequência interna (ex: `8-6` em `9-T-2`).
- **Overcards (3 a 6 outs descontados)**: cartas na mão maiores que a maior carta do board (peso completo só quando `equityUsageWeight >= 0.5`).
- **Combo Draw (12 a 15 outs)**: ex: Flush Draw + OESD (`15` outs $\rightarrow$ favorito ou *coin flip* contra Top Pair!).

**Estimativa de Equidade (`drawEquity`)**:
- No **`Flop`** (2 cartas por vir, considerando sobrevivência até River):
  $$\text{drawEquity}_{\text{flop}} \approx \min(0.60, \text{cleanOuts} \times 0.04)$$
- No **`Turn`** (1 carta por vir):
  $$\text{drawEquity}_{\text{turn}} \approx \min(0.42, \text{cleanOuts} \times 0.022)$$

*(Nota: em potes multiway com 3+ jogadores, aplica-se um desconto de `0.85×` nos outs não-nuts para evitar que bots paguem draws dominados).*

#### C. Analisador de Textura do Board (`BoardTexture`)
Calculado diretamente sobre as cartas comunitárias visíveis:
- **`wetnessScore` (`0.0` a `1.0`)**: soma pontos para presença de `two-tone` (`+0.25`), `monotone` (`+0.40`), cartas conectadas no intervalo de 4 ranks (`+0.25` a `+0.35`), e reduz quando o board está dobrado (`-0.20`).
- **Impacto na Decisão**:
  - **Board Seco (`wetness < 0.35`, ex: `K-7-2 rainbow`)**: C-bet mais frequente (`+12%`) com sizing menor (`33%` do pote); maior probabilidade de *Slowplay* em `Regular`+.
  - **Board Molhado (`wetness >= 0.65`, ex: `J-T-8 two-tone`)**: C-bet mais seletiva porém com sizing protetor maior (`65%–75%` do pote); semi-blefes agressivos com Combo Draws.

#### D. Pot Odds vs Equidade e Árvore Pós-Flop (`C-Bet`, `Check-Raise`, `Barrel`, `Fold`)

Quando o bot **enfrenta uma aposta (`toCall > 0`)**:
$$\text{potOdds} = \frac{\text{toCall}}{\text{potSize} + \text{toCall}}$$

A equidade total aproximada `estEquity` combina o `MadeHandTier` contra o range esperado do agressor + `drawEquity`:
- Se `estEquity >= potOdds + raiseMargin` (mãos `Tier 4–5` ou `Combo Draws` agressivos em níveis `Shark+`): executa **`"Raise"` / `Check-Raise`** (sizing `2.6×–3.2×` a aposta anterior).
- Se `estEquity >= potOdds - impliedOddsBonus * equityUsageWeight`: executa **`"Call"`**.
- Caso contrário: **`"Fold"` disciplinado** (a menos que o módulo de erro simulado do nível `Rookie`/`Casual` produza um *hero call* ruim!).

Quando o bot **tem a iniciativa ou ação está em Check (`toCall === 0`)**:
1. **Continuation Bet (`C-Bet`) no Flop**: se o bot foi o último agressor pré-flop (`isPreFlopAggressor`), dispara `C-Bet` conforme a taxa base do nível ajustada por `MadeHandTier`, presença de `drawOuts >= 4` e `wetnessScore`.
2. **Multi-Street Barreling (`Turn` e `River`)**:
   - No `Turn`: continua apostando (`Second Barrel`) com `Tier >= 3`, `Combo Draws`, ou `Bluff` em *scare cards* (ex: Ás/Rei caindo no Turn para o agressor pré-flop em `Shark+`).
   - No `River`: polariza a estratégia (`Balanced`/`Pro`/`Master`): aposta por valor (`Tier >= 3` forte em 1–2 streets; `Tier >= 4` para 3 streets) e transforma **apenas draws falhos com bloqueadores** (*missed flush/straight draws* sem valor de showdown) em blefes na proporção calibrada pelo sizing ($\text{BluffRatio} \approx \frac{\text{betSize}}{\text{pot} + 2 \times \text{betSize}}$).
   - Mãos de força média (`Tier 1–2`) tendem a dar **`"Check"`** no River buscando um Showdown barato (*showdown value*).

---

### 4.4 Estágio 3 — Adaptação para Torneios Sit & Go (`ICM-lite`)

Nos torneios **`Tournaments` (Sit & Go)**, preservar a sobrevivência no torneio vale mais do que acumular fichas marginais quando os blinds sobem ou a mesa se aproxima da premiação (`"1st Place"` e `"2nd Place"`):

1. **Métrica de Profundidade (`stackBB` e `M-Ratio`)**:
   $$\text{stackBB} = \frac{\text{bot.stack}}{\text{bigBlind}}, \qquad M = \frac{\text{bot.stack}}{\text{smallBlind} + \text{bigBlind}}$$
2. **Zona *Push/Fold* (`stackBB <= 12 BB` no Pré-Flop)**:
   - Para evitar comprometer metade do stack e desistir no Flop, bots `Casual`+ (progressivamente mais precisos até `Master`) passam a converter raises pré-flop em **`"All-In"` direto** ou **`"Fold"`**.
   - A amplitude do range de *Shove* aumenta conforme `stackBB` cai (`12 BB` $\rightarrow$ `8 BB` $\rightarrow$ `5 BB`) e conforme o bot está em posição tardia (`CO`, `BTN`, `SB`), roubando os blinds.
3. **Fator Bolha (*Bubble Factor* — `ICM-lite`)**:
   - Em um SNG de `3–6` jogadores (que premia os **2 primeiros**), quando restam exatamente **3 jogadores vivos** (`Bolha da Premiação`):
     - **Short Stack vs Big Stack**: aplica `bubbleFactor = 1.25` a `1.45` (exige muito mais equidade para pagar um All-In, deixando outro short stack ser eliminado antes).
     - **Chip Leader vs Stacks Médios**: reduz restrição para pressionar com *Open Shoves* (`aggressionBonus = +15%`), explorando o medo de eliminação dos oponentes.
   - Em `Rookie`, `icmAwareness = 0.0` (ignora a bolha); em `Regular` = `0.55`; em `Master` = `1.00`.

---

### 4.5 Especificação TypeScript do Módulo de Decisão

```typescript
export type BotDifficultyTier = 'Rookie' | 'Casual' | 'Regular' | 'Shark' | 'Pro' | 'Master';

export type BotArchetype =
  | 'Tight-Passive'
  | 'Loose-Passive'
  | 'Tight-Aggressive'
  | 'Loose-Aggressive'
  | 'Maniac'
  | 'Balanced';

export interface BotTierConfig {
  tier: BotDifficultyTier;
  baseVpip: number;
  basePfr: number;
  threeBetRate: number;
  cbetFlopRate: number;
  bluffRate: number;
  positionAwareness: number; // 0..1
  equityUsage: number;       // 0..1
  trapRate: number;          // 0..1
  errorRate: number;         // 0..1
  icmAwareness: number;      // 0..1
}

export interface BotProfile {
  id: string;
  username: string;
  tier: BotDifficultyTier;
  archetype: BotArchetype;
  tiltHandsRemaining: number;
}

export interface BotObservationView {
  handId: string;
  mode: 'CASH' | 'TOURNAMENT';
  street: 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER';
  activePlayersCount: number;     // 2..6
  aliveTournamentPlayers: number; // usado para bolha SNG
  paidPlaces: number;             // 1 (2-max) ou 2 (3..6-max)
  botSeatIndex: number;
  position: 'BTN' | 'SB' | 'BB' | 'UTG' | 'HJ' | 'CO';
  holeCards: [number, number];
  boardCards: number[];
  smallBlind: number;
  bigBlind: number;
  potTotal: number;
  botStack: number;
  effectiveOpponentStack: number;
  streetCommitted: number;
  currentBet: number;
  isPreflopAggressor: boolean;
  facingBetLevel: 'UNOPENED' | 'LIMPERS' | 'SINGLE_RAISE' | 'THREE_BET_PLUS';
  bounds: {
    canCheck: boolean;
    canFold: boolean;
    canCall: boolean;
    callAmount: number;
    canBet: boolean;
    canRaise: boolean;
    minBetOrRaiseTo: number;
    maxBetOrRaiseTo: number;
  };
  speedSetting: 'Normal' | 'Fast';
}

export interface BotDecision {
  action: 'FOLD' | 'CHECK' | 'CALL' | 'BET' | 'RAISE';
  amountTo?: number; // total na street para BET/RAISE
  thinkDelayMs: number;
  internalTag: 'VALUE' | 'SEMI_BLUFF' | 'BLUFF' | 'TRAP' | 'POT_CONTROL' | 'PUSH_FOLD' | 'SIMULATED_ERROR';
}

export function decideBotAction(
  obs: BotObservationView,
  profile: BotProfile,
  rng: { nextFloat(): number }
): BotDecision {
  // 1. Seleciona parâmetros da sala + delta do arquétipo + estado temporário de tilt
  // 2. Se TOURNAMENT && PREFLOP && stackBB <= 12 -> avalia Nash-lite Push/Fold + Bubble Factor
  // 3. Se PREFLOP -> evaluatePreflop(obs, params, rng)
  // 4. Se POSTFLOP -> evaluatePostflop(obs, params, rng) (MadeHandTier + Outs + BoardTexture + PotOdds)
  // 5. Aplica camada de erro humano simulado (se rng.nextFloat() < effectiveErrorRate)
  // 6. Clampa valores estritamente em obs.bounds e calcula thinkDelayMs(obs, decision, rng)
  throw new Error('Implementacao de referencia especificada na arquitetura');
}
```

---

## 5. Humanização e Ritmo de Jogo (`Think Time`)

Bots que respondem em `0 ms` tornam o ritmo artificial e dificultam que o jogador humano acompanhe quem deu `"Fold"`, `"Check"` ou `"Raise"` em uma tela Portrait. Por outro lado, bots lentos demais tornam partidas casuais entediantes.

### 5.1 Curva de Latência Natural por Complexidade

O tempo de resposta (`thinkDelayMs`) é sorteado usando uma distribuição triangular suave (`(u1 + u2) / 2`) centrada na faixa esperada da decisão:

| Tipo de Decisão do Bot | Faixa Base (`Normal` `1.0×`) | Faixa em `Fast` (`0.5×`) | Objetivo de UX |
| :--- | :---: | :---: | :--- |
| **Snap-Fold / Ação Trivial** (lixo pré-flop vs raise) | `350 – 600 ms` | `200 – 320 ms` | Mantém a mesa ágil sem parecer robótica |
| **Check / Call Rotineiro** | `550 – 950 ms` | `280 – 480 ms` | Dá tempo ao olho humano ler a ficha e o badge |
| **Open Raise / C-Bet Padrão** | `700 – 1,200 ms` | `350 – 600 ms` | Cria micro-antecipação antes de o jogador agir |
| **Decisão Complexa** (enfrentando All-In, 3-Bet ou River grande) | `1,100 – 1,850 ms` | `550 – 925 ms` | Comunica peso emocional da jogada sem frustrar |

### 5.2 Preferência `"Bot Speed"` em `Settings`

Na tela **`Settings`** (acessível pelo Menu Hub `2×4`: `Rewards`, `Wheel`, `Faces`, `Backs`, `Themes`, `Chips`, `Membership`, `Settings`):
- O jogador pode alternar `"Bot Speed"` entre **`"Normal"`** (`1.0×`, padrão recomendado na estética serena *Offsuit*) e **`"Fast"`** (`0.5×`, respeitando piso mínimo de `200 ms` para não atropelar animações de cartas/fichas — além de poder oferecer modo **`"Instant"`** opcional pós-`Fold` para acelerar o restante da mão até o `Showdown`).
- Se o jogador fechar a mesa (`"Leave Table"`) ou colocar o app em background durante o timer de pensamento do bot, o temporizador é cancelado de forma limpa e retomado do `GameStateSnapshot` ao retornar.

---

## 6. Anti-Frustração, Fair Play e Experiência Casual

### 6.1 Compromisso Absoluto de Jogo Limpo (*Fair Play*)

A confiança do jogador de poker depende da certeza de que o jogo não é manipulado:
- **Zero Acesso às Cartas Ocultas**: os bots **nunca** consultam as *hole cards* do jogador humano nem cartas não reveladas do baralho para decidir blefar ou pagar.
- **RNG Intocável**: o embaralhamento CSPRNG nunca gera "action flops" artificiais, nunca força bad beats contra o jogador para drenar fichas e nunca "protege" o jogador viciando o River.

### 6.2 Como Garantimos Experiência Casual sem Viciar o Baralho

1. **Curva de Sala Justa (`Journey`)**: iniciantes na `Kitchen Table` enfrentam bots `Rookie` que cometem erros estratégicos reais (limpam demais, pagam fora de odds e blefam pouco), permitindo que um jogador que aprende conceitos básicos vença naturalmente a longo prazo.
2. **Economia 100% Free-to-Play (*Play Money*) Sem Bloqueio Offline**:
   - Nunca há dinheiro real nem compra de fichas.
   - Se o bankroll baixar de `200` fichas, o jogador conta com **recarga gratuita periódica**, **bônus diário (`Rewards` / `Wheel`)**, opção voluntária de assistir a anúncio premiado (**Rewarded Ad**) e **`Emergency Bailout`** gratuito offline caso todos os cooldowns estejam ativos e não haja conexão para anúncios.
3. **Sem Toxicidade Social**:
   - **Zero chat na mesa** (nem texto, nem spam de emojis), preservando o foco calmo e minimalista.
4. **Feedback de Progresso Fora da Mesa**:
   - Mesmo em sessões curtas ou com variância negativa, o jogador avança em **`Missions & Achievements`** e **`Season`** (na tela `Journey`) e acompanha suas métricas básicas no perfil: `"Hands Played"`, `"Wins"`, `"Biggest Pot"`, `"Best Hand"`, `"Tournaments Won"` e `"Win Streak"`.

---

## 7. Estratégia de Balanceamento e Simulação de 100.000 Mãos

Antes de qualquer ajuste de pesos da IA ir para produção, o comportamento estatístico e a escada de winrates devem ser validados em um runner *headless* em TypeScript (`scripts/simulate-bots.ts`) executando **100.000 mãos** com `SeededRng`.

### 7.1 Bateria de Validação Obrigatória

| Suite de Simulação | Volume | O Que Valida | Critério de Aprovação |
| :--- | :---: | :--- | :--- |
| **1. Calibração Homogênea** (6 bots iguais por tier, todos os 6 níveis) | `100,000` mãos por nível | Aderência estatística a `VPIP`, `PFR`, `3-Bet%`, `C-Bet%` | Desvio absoluto $\le \pm 2.5\%$ em relação aos alvos da Seção 2.1 |
| **2. Escada Hierárquica (`Tier N+1` vs `5 × Tier N`)** | `100,000` mãos por confronto | Garante que cada nível superior é genuinamente mais forte | `Casual > Rookie` ($\ge +18$ `BB/100`); `Regular > Casual` ($\ge +12$ `BB/100`); `Shark > Regular` ($\ge +7$ `BB/100`); `Pro > Shark` ($\ge +4$ `BB/100`); `Master > Pro` ($\ge +2.5$ `BB/100`) |
| **3. Stress de Variedade (`2-max`, `3-max`, `6-max` Cash & SNG)** | `50,000` mãos + `5,000` SNGs | Estabilidade em Heads-Up, Push/Fold, Side Pots e Dead Button | `0` exceções não tratadas; conservação de fichas exata em `100%` das mãos |
| **4. Teste de Regressão de Fair Play** | `10,000` mãos com mock auditado | Garante que `decideBotAction` não recebe `deck` nem cartas fechadas adversárias | Verificação estática de tipos + runtime `Object.freeze` em `BotObservationView` |

### 7.2 Métricas Coletadas pelo Relatório Headless

Ao término de cada execução de 100.000 mãos, o script imprime um resumo estruturado por `tier` e `archetype`:
- **`BB/100`**: ganho líquido médio em Big Blinds a cada 100 mãos (com intervalo de confiança de 95%).
- **`VPIP` / `PFR` / `3-Bet` / `Fold to 3-Bet` / `Flop C-Bet` / `WTSD%` (*Went to Showdown*) / `W$SD%` (*Won Money at Showdown*)**.
- **Distribuição de Tempos Computacionais**: garantindo média $< 1\text{ ms}$ em Node/Bun e $< 5\text{ ms}$ em JS runtime mobile (Hermes), viabilizando simulações rápidas em CI/CD a cada alteração na IA.
