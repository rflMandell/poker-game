# 02 — Regras de Poker e Arquitetura da Engine (`Suited Poker Engine`)

> **Documento Técnico de Referência** | Projeto: **Suited Poker**  
> Plataforma alvo: **iOS + Android** (React Native + Expo, TypeScript) | Orientação principal: **Retrato (Portrait)** com suporte responsivo a **Paisagem (Landscape)**  
> Escopo do MVP: **No-Limit Texas Hold'em** (`Cash Games` e `Tournaments` Sit & Go offline), mesas de **2 a 6 jogadores (`2-max` a `6-max`)**, **100% single-player offline contra bots (IA)**.

---

## 1. Visão Geral e Princípios da Engine

A engine de regras do **Suited Poker** reside como um módulo puro em **TypeScript** (`src/engine/`, composto por `types.ts`, `prng.ts`, `deck.ts`, `handEvaluator.ts`, `potManager.ts`, `bettingRules.ts`, `tournamentClock.ts` e `tableStateMachine.ts`), completamente desacoplado de React, componentes visuais, animações, áudio ou armazenamento nativo. Essa separação garante:

1. **Determinismo e Testabilidade Headless**: qualquer mão pode ser executada e validada em testes automatizados (incluindo simulações de 100.000 mãos em CLI Node/Bun) sem interface gráfica.
2. **Fonte Única de Verdade (*Single Source of Truth*)**: a UI apenas renderiza projeções imutáveis do estado da engine e despacha comandos validados (`PlayerActionCommand`).
3. **Invariante de Conservação de Fichas**: em nenhuma transição de estado fichas podem ser criadas ou destruídas acidentalmente durante uma mão:
   $$\sum_{p \in \text{Seats}} p.\text{stack} + \sum_{k} \text{pot}_k.\text{amount} + \sum_{p \in \text{Seats}} p.\text{streetCommitted} = \text{TotalChipsOnTable}$$
4. **Integridade Offline (*Zero Cheating*)**: o baralho é embaralhado integralmente antes da distribuição e persistido em snapshot local; nem a IA dos bots nem a UI têm acesso às cartas fechadas dos demais jogadores ou às cartas ainda não reveladas do deck.

### 1.1 Glossário Canônico de Rótulos da Interface (EN-US)

Toda a lógica documentada aqui está em **Português do Brasil (PT-BR)**, porém todos os textos exibidos ao jogador dentro do aplicativo **Suited Poker** seguem rigorosamente os rótulos em **Inglês (EN-US)** abaixo:

| Categoria | Rótulo Oficial na UI (EN-US) | Descrição Funcional (PT-BR) |
| :--- | :--- | :--- |
| **Ações na Mesa** | `"Fold"` | Desistir da mão e abrir mão do pote atual |
| **Ações na Mesa** | `"Check"` | Passar a vez sem apostar (quando não há aposta pendente) |
| **Ações na Mesa** | `"Call"` | Igualar a aposta atual para permanecer na mão |
| **Ações na Mesa** | `"Bet"` | Realizar a primeira aposta em uma street pós-flop |
| **Ações na Mesa** | `"Raise"` | Aumentar uma aposta já existente na street |
| **Ações na Mesa** | `"All-In"` | Apostar todas as fichas restantes do próprio stack |
| **Posições / Badges** | `"Dealer"` / `"D"` | Marcador do botão (`BTN`) que define a ordem de ação |
| **Posições / Badges** | `"Small Blind"` (`"SB"`) | Aposta obrigatória menor postada à esquerda do botão |
| **Posições / Badges** | `"Big Blind"` (`"BB"`) | Aposta obrigatória maior (define `1 BB` da mesa) |
| **Posições / Badges** | `"UTG"`, `"HJ"`, `"CO"` | Siglas posicionais (*Under the Gun*, *Hijack*, *Cutoff*) |
| **Fases (Streets)** | `"Pre-Flop"`, `"Flop"`, `"Turn"`, `"River"`, `"Showdown"` | Etapas da mão exibidas no HUD minimalista |
| **Potes e Resultados** | `"Pot"`, `"Main Pot"`, `"Side Pot"`, `"Split Pot"` | Pote principal, potes paralelos de all-in e empate |
| **Potes e Resultados** | `"Winner"`, `"Tie"`, `"Best Hand"` | Indicação de vencedor, empate e melhor combinação |
| **Fluxo Cash / SNG** | `"Rebuy"`, `"Top-Up"`, `"Cash Out"`, `"Leave Table"` | Recarga, complemento de stack e saída da mesa Cash |
| **Fluxo Cash / SNG** | `"Next Hand"`, `"Play Again"`, `"Eliminated"`, `"Blinds Up!"` | Avanço de mão, reinício, eliminação e subida de blinds |
| **Modos Futuros** | `"Coming soon!"` | Badge para variantes e recursos pós-MVP bloqueados |

---

## 2. Baralho, Representação de Cartas e Embaralhamento (CSPRNG)

### 2.1 Baralho Padrão e Codificação Numérica

O **No-Limit Texas Hold'em** utiliza um baralho padrão de **52 cartas** (sem coringas):

- **4 Naipes (`Suit`)**:
  - `0` = `Clubs` (`c`, Paus)
  - `1` = `Diamonds` (`d`, Ouros)
  - `2` = `Hearts` (`h`, Copas)
  - `3` = `Spades` (`s`, Espadas)
- **13 Valores (`Rank`)** mapeados de `0` a `12` (ou `2` a `14`):
  - `0..8` $\rightarrow$ `2, 3, 4, 5, 6, 7, 8, 9, T` (10)
  - `9` $\rightarrow$ `J` (Jack)
  - `10` $\rightarrow$ `Q` (Queen)
  - `11` $\rightarrow$ `K` (King)
  - `12` $\rightarrow$ `A` (Ace)

Cada carta possui um identificador inteiro compacto **`CardId` (`0..51`)**:

$$\text{CardId} = \text{suit} \times 13 + \text{rank}$$

Assim:
- $\text{rank} = \text{cardId} \bmod 13 \in [0, 12]$
- $\text{suit} = \lfloor \text{cardId} / 13 \rfloor \in [0, 3]$

Essa representação evita objetos pesados dentro de loops de avaliação, reduz drasticamente o consumo de memória e permite serialização instantânea do baralho em snapshots (`number[]`).

### 2.2 Algoritmo Fisher-Yates com CSPRNG e Eliminação de Viés

O embaralhamento utiliza **Fisher-Yates (Knuth Shuffle)** percorrendo do índice `51` até `1`. Em partidas reais no iOS e Android, a fonte de aleatoriedade deve ser obrigatoriamente criptograficamente segura (**CSPRNG**) via `expo-crypto` (`Crypto.getRandomValues`), nunca `Math.random()`.

Para evitar *modulo bias* (viés de resto ao mapear um `Uint32` para o intervalo $[0, i]$ quando $2^{32}$ não é múltiplo de $i + 1$), utiliza-se **amostragem por rejeição (*Rejection Sampling*)**:

```typescript
export interface RngProvider {
  /** Retorna inteiro uniforme no intervalo [0, maxExclusive - 1] */
  nextInt(maxExclusive: number): number;
}

export class CryptoRng implements RngProvider {
  private readonly buf = new Uint32Array(1);

  nextInt(maxExclusive: number): number {
    if (maxExclusive <= 1) return 0;
    const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
    while (true) {
      crypto.getRandomValues(this.buf);
      const val = this.buf[0];
      if (val < limit) {
        return val % maxExclusive;
      }
    }
  }
}

export function shuffleDeck(rng: RngProvider): Uint8Array {
  const deck = new Uint8Array(52);
  for (let i = 0; i < 52; i++) deck[i] = i;

  for (let i = 51; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}
```

> [!NOTE]
> Para suítes de teste e reprodução exata de bugs, um `SeededRng` (ex: *Mulberry32* ou *xoshiro128\*\**) implementa a mesma interface `RngProvider`. Em build de produção para usuários finais, apenas `CryptoRng` é usado na mesa.

### 2.3 Consumo de Cartas do Baralho e *Burn Cards*

Em uma mesa máxima de **6 jogadores**, o consumo máximo por mão é:
- $6 \times 2 = 12$ cartas fechadas (*Hole Cards*)
- $3$ cartas queimadas (*Burn Cards*: 1 antes do `"Flop"`, 1 antes do `"Turn"`, 1 antes do `"River"`)
- $5$ cartas comunitárias (*Board*: 3 Flop + 1 Turn + 1 River)
- **Total máximo**: $20$ cartas das $52$ disponíveis (sobram sempre $\ge 32$ cartas).

As *burn cards* permanecem ocultas na camada de estado (`deckCursor` avança 1 posição antes de revelar Flop/Turn/River), mantendo fidelidade às regras oficiais de cassino sem poluir a interface minimalista.

---

## 3. Mesa, Assentos e Posições (`2-max` a `6-max`)

### 3.1 Topologia Lógica em Retrato (Portrait) e Sentido Horário

O Suited Poker suporta mesas configuráveis de **2 a 6 assentos (`maxSeats` $\in \{2, 3, 4, 5, 6\}$)**.
- O **Assento `0`** é reservado ao jogador humano e fica ancorado na parte inferior central da tela no layout **Portrait** (otimizado para uso com uma mão).
- Os assentos dos bots são indexados em **sentido horário** (`1`, `2`, ..., `maxSeats - 1`).
- Quando uma mesa está em **Cash Game** ou **Tournament** com eliminações, apenas jogadores elegíveis para a mão (`status === 'ACTIVE'` com `stack > 0`) recebem cartas e compõem a ordem posicional.

### 3.2 Mapeamento de Posições por Quantidade de Jogadores na Mão

Seja $N \in \{2, 3, 4, 5, 6\}$ o número de jogadores participando da mão atual, ordenados em sentido horário começando pelo **`"Dealer"` (`BTN`)**:

| Jogadores na Mão ($N$) | Ordem Posicional (Sentido Horário a partir do Botão) | Observações de Regra |
| :---: | :--- | :--- |
| **6** | `BTN` $\rightarrow$ `SB` $\rightarrow$ `BB` $\rightarrow$ `UTG` $\rightarrow$ `HJ` $\rightarrow$ `CO` | Mesa cheia padrão do Suited Poker (`6-max`) |
| **5** | `BTN` $\rightarrow$ `SB` $\rightarrow$ `BB` $\rightarrow$ `UTG` $\rightarrow$ `CO` | Remove-se `HJ` |
| **4** | `BTN` $\rightarrow$ `SB` $\rightarrow$ `BB` $\rightarrow$ `CO` | O primeiro a agir pré-flop também atua como `UTG` |
| **3** | `BTN` $\rightarrow$ `SB` $\rightarrow$ `BB` | `BTN` é o primeiro a agir no Pré-Flop |
| **2 (Heads-Up)** | `BTN (SB)` $\rightarrow$ `BB` | **Regra especial de Heads-Up** detalhada abaixo |

### 3.3 Regra Especial de Heads-Up (2 Jogadores)

Quando há exatamente **2 jogadores ativos** na mão (`2-max` nativo ou reta final de um Sit & Go):

1. **O `"Dealer"` (`BTN`) acumula a função de `"Small Blind"` (`SB`)**: ele recebe o botão visual `"D"` e posta o valor de `Small Blind`.
2. **O oponente é o `"Big Blind"` (`BB`)**: posta o valor de `Big Blind`.
3. **Ordem de Distribuição (*Dealing*)**: a primeira carta é entregue ao `"Big Blind"`, seguida do `"Dealer"` (`SB`), repetindo na segunda volta.
4. **Ordem de Ação no `"Pre-Flop"`**:
   - **`"Dealer"` / `"Small Blind"` age PRIMEIRO** (pode `"Fold"`, `"Call"` para completar 1 BB, ou `"Raise"`).
   - **`"Big Blind"` age POR ÚLTIMO** (pode `"Check"` se o BTN deu apenas Call, ou `"Raise"`).
5. **Ordem de Ação no Pós-Flop (`"Flop"`, `"Turn"`, `"River"`)**:
   - **`"Big Blind"` age PRIMEIRO** (pois está imediatamente à esquerda do `"Dealer"`).
   - **`"Dealer"` / `"Small Blind"` age POR ÚLTIMO**, preservando a vantagem posicional pós-flop do Botão.

### 3.4 Ordem Padrão de Ação para 3 a 6 Jogadores

- **Pré-Flop**: inicia no primeiro jogador ativo à esquerda do `"Big Blind"` (`UTG` em 5–6 jogadores; `CO` em 4; `BTN` em 3) e segue no sentido horário até encerrar no `"Big Blind"` (caso não haja aumentos subsequentes).
- **Pós-Flop (`Flop`, `Turn`, `River`)**: inicia no primeiro jogador não-desistente (`!folded && !allIn`) à esquerda do `"Dealer"` (`SB`, depois `BB`, etc.) e termina no `"Dealer"` (`BTN`).

---

## 4. Formatos do MVP e Modalidades Futuras

O MVP do Suited Poker contempla exclusivamente **No-Limit Texas Hold'em** em dois formatos offline contra bots: **`Cash Games`** e **`Tournaments`** (Sit & Go).

### 4.1 Comparação Completa: `Cash Games` vs `Tournaments`

| Critério | `Cash Games` | `Tournaments` (Sit & Go Offline) |
| :--- | :--- | :--- |
| **Número de Jogadores** | Selecionável: `2` a `6` (`2-max` a `6-max`) | Selecionável: `2` a `6` (`2-max` a `6-max`) |
| **Entrada / Buy-in** | Entre `Min Buy-in` (20–30 BB da sala) e `Max Buy-in` (`100 BB`) | Buy-in fixo da mesa; todos iniciam com o mesmo **Starting Stack** |
| **Blinds** | Fixos conforme a sala escolhida | Escalonados progressivamente por níveis a cada $K$ mãos |
| **Antes** | Sem Ante no MVP | Sem Ante no MVP (leitura limpa no HUD em Portrait) |
| **Rebuy / Top-Up** | `"Rebuy"` quando zerado e `"Top-Up"` até `100 BB` entre mãos | **Sem Rebuy / Sem Add-on** (formato *Freezeout*) |
| **Bots Eliminados** | Bot zerado faz rebuy automático ou cede lugar a novo bot entre mãos | Bot zerado recebe status `"Eliminated"` e não retorna na partida |
| **Saída da Mesa** | Livre entre mãos via `"Cash Out"` / `"Leave Table"` levando o stack | Ao sair antes do fim, jogador desiste da disputa (`"Eliminated"`) |
| **Condição de Término** | Infinito até o jogador escolher `"Leave Table"` | Termina quando resta apenas **1 jogador** (`"1st Place"`) |
| **Premiação (Payout)** | Conversão direta 1:1 das fichas do stack para o bankroll | **`2-max`**: 1º = `100%` \| **`3–4-max`**: 1º = `70%`, 2º = `30%` \| **`5–6-max`**: 1º = `65%`, 2º = `35%` |
| **Rake / Taxa** | `0%` (100% *Play Money* transparente e anti-frustração) | `0%` fee em `Kitchen Table` e `Neighborhood`; `5%–10%` *Entry Fee* virtual nas demais (`100%` do *Prize Pool* vai para os vencedores) |

### 4.2 As 6 Salas Canônicas (*Journey*) na Engine

Cada uma das 6 salas canônicas da tela `Journey` parametriza tanto as mesas de **Cash Games** quanto os tiers equivalentes de **Tournaments** e vincula o nível exato de inteligência artificial dos bots:

| # | Sala Canônica (`Journey`) | Blinds (`SB / BB`) | `Min Buy-in` (Cash) | `Max Buy-in` Sugerido (`100 BB`) | Nível de IA (`BotDifficulty`) |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **1** | `Kitchen Table` | `5 / 10` | `200` (`20 BB`) | `1,000` | `Rookie` |
| **2** | `Neighborhood Game` | `25 / 50` | `1,000` (`20 BB`) | `5,000` | `Casual` |
| **3** | `Downtown Cardroom` | `100 / 200` | `5,000` (`25 BB`) | `20,000` | `Regular` |
| **4** | `Velvet Lounge` | `500 / 1,000` | `25,000` (`25 BB`) | `100,000` | `Shark` |
| **5** | `High Roller Suite` | `2,500 / 5,000` | `150,000` (`30 BB`) | `500,000` | `Pro` |
| **6** | `Monte Carlo Private` | `25,000 / 50,000` | `1,500,000` (`30 BB`) | `5,000,000` | `Master` |

> [!TIP]
> Observe que o `Min Buy-in` das salas segue exatamente a progressão canônica (`200`, `1,000`, `5,000`, `25,000`, `150,000`, `1,500,000`), exigindo stacks ligeiramente maiores nas salas avançadas (de `20 BB` até `30 BB` de entrada mínima), enquanto o `Max Buy-in` padrão de `100 BB` preserva espaço para jogo pós-flop profundo.

### 4.3 Especificação Detalhada de Tournaments (Sit & Go Offline)

#### A. Stack Inicial e Estrutura de Blinds Escalonada

Em um Sit & Go offline, todos os participantes iniciam o torneio no **Nível 1** com **`1,500` fichas de torneio** (`75 BB` iniciais para blinds `10/20`). Por ser uma experiência single-player mobile em que o jogador pode pausar ou jogar no próprio ritmo sem pressão artificial de relógio, a subida de blinds ocorre de forma determinística a cada **6 mãos completas** (com alerta discreto `"Blinds Up!"` no topo da mesa antes do `DEAL_POST_BLINDS`):

| Nível (`Level`) | Mãos do Nível | Blinds (`SB / BB`) | BB em relação ao Stack Inicial (`1,500`) |
| :---: | :---: | :---: | :---: |
| **Level 1** | Mãos `1–6` | `10 / 20` | `75.0 BB` |
| **Level 2** | Mãos `7–12` | `15 / 30` | `50.0 BB` |
| **Level 3** | Mãos `13–18` | `25 / 50` | `30.0 BB` |
| **Level 4** | Mãos `19–24` | `50 / 100` | `15.0 BB` |
| **Level 5** | Mãos `25–30` | `75 / 150` | `10.0 BB` |
| **Level 6** | Mãos `31–36` | `100 / 200` | `7.5 BB` |
| **Level 7** | Mãos `37–42` | `150 / 300` | `5.0 BB` |
| **Level 8** | Mãos `43–48` | `200 / 400` | `3.75 BB` |
| **Level 9** | Mãos `49–54` | `300 / 600` | `2.5 BB` |
| **Level 10+** | A cada `6` mãos | Dobra a partir de `500 / 1,000` | Teto de encerramento garantido |

#### B. Premiação Oficial (`1st Place` / `2nd Place`)

Seja $\text{PrizePool} = \text{BuyIn}_{\text{líquido}} \times \text{InitialPlayers}$:
- **Mesas de 2 jogadores (`2-max`, Heads-Up)**:
  - `"1st Place"`: **`100%`** do `PrizePool`.
- **Mesas de 3 ou 4 jogadores (`3-max` / `4-max`)**:
  - `"1st Place"`: **`70%`** do `PrizePool` (arredondado para cima caso haja resto de divisão inteira).
  - `"2nd Place"`: **`30%`** do `PrizePool` (`PrizePool - FirstPlacePrize`).
  - `3rd` e `4th Place`: `0` fichas (recebem XP/progresso de `Missions & Achievements`).
- **Mesas de 5 ou 6 jogadores (`5-max` / `6-max`)**:
  - `"1st Place"`: **`65%`** do `PrizePool` (arredondado para cima caso haja resto de divisão inteira).
  - `"2nd Place"`: **`35%`** do `PrizePool` (`PrizePool - FirstPlacePrize`).
  - `3rd` a `6th Place`: `0` fichas (recebem XP/progresso de `Missions & Achievements`).

### 4.4 Modalidades e Recursos Futuros (`"Coming soon!"`)

A camada de domínio (`TableConfig`, `GameVariant`, `LobbyMode`) já define tipagem extensível para recursos pós-MVP exibidos na interface com o badge oficial **`"Coming soon!"`**, bloqueando interação enquanto comunica o roadmap:

| Item Futuro | Badge na UI | Impacto Futuro na Engine |
| :--- | :--- | :--- |
| **Omaha (PLO)** | `"Coming soon!"` | `holeCardCount = 4`, avaliador obrigatório **exatamente 2 da mão + 3 do board**, limite *Pot-Limit* (`maxRaise = potAfterCall + currentBet`). |
| **Short Deck** | `"Coming soon!"` | Baralho reduzido de `36` cartas (remove `2, 3, 4, 5`), **Flush vence Full House**, straight mínimo `A-6-7-8-9`. |
| **Spin & Go** | `"Coming soon!"` | Sit & Go `3-max` Hyper-Turbo (`500` fichas iniciais, blinds a cada `3` mãos) com sorteio CSPRNG ponderado de multiplicador (`2x` a `1,000x`) no início. |
| **Private Tables** | `"Coming soon!"` | Criação de salas por código/convite com parâmetros customizáveis de blinds, tamanho de mesa e velocidade. |
| **Online Multiplayer** | `"Coming soon!"` | Substituição do `LocalTableRunner` por adaptador autoritativo servidor-cliente via WebSockets mantendo a mesma interface de eventos/comandos. |

---

## 5. Máquina de Estados da Mão (*Hand State Machine*)

A engine governa cada mão através de uma máquina de estados finita e determinística. Nenhuma ação de jogador ou transição de street pode ocorrer fora do estado esperado.

### 5.1 Diagrama de Estados (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> DEAL_POST_BLINDS : Iniciar nova mao
    DEAL_POST_BLINDS --> PREFLOP : Blinds postados e hole cards distribuidas

    PREFLOP --> FOLD_WIN : Resta apenas 1 jogador ativo
    PREFLOP --> ALL_IN_RUNOUT : Ate 1 jogador com fichas e 2 ou mais no pote
    PREFLOP --> FLOP : Rodada encerrada com 2 ou mais com fichas

    FLOP --> FOLD_WIN : Resta apenas 1 jogador ativo
    FLOP --> ALL_IN_RUNOUT : Ate 1 jogador com fichas e 2 ou mais no pote
    FLOP --> TURN : Rodada encerrada com 2 ou mais com fichas

    TURN --> FOLD_WIN : Resta apenas 1 jogador ativo
    TURN --> ALL_IN_RUNOUT : Ate 1 jogador com fichas e 2 ou mais no pote
    TURN --> RIVER : Rodada encerrada com 2 ou mais com fichas

    RIVER --> FOLD_WIN : Resta apenas 1 jogador ativo
    RIVER --> SHOWDOWN : Rodada encerrada com 2 ou mais elegiveis

    ALL_IN_RUNOUT --> SHOWDOWN : Cartas comunitarias completas reveladas

    FOLD_WIN --> SETTLEMENT : Pote unico atribuido sem revelar cartas
    SHOWDOWN --> SETTLEMENT : Potes avaliados e vencedores definidos

    SETTLEMENT --> HAND_OVER : Stacks atualizados e jogadores zerados tratados

    HAND_OVER --> TOURNAMENT_END : Sit and Go com apenas 1 sobrevivente
    HAND_OVER --> IDLE : Cash Game ou torneio continua para proxima mao
    TOURNAMENT_END --> [*]
```

### 5.2 Especificação Detalhada de Cada Estado

| Estado | Responsabilidades da Engine | Condição de Saída |
| :--- | :--- | :--- |
| **`IDLE`** | Aguarda início da mão. Em Cash Games processa solicitações pendentes de `"Rebuy"`, `"Top-Up"`, entrada/saída de bots ou `"Leave Table"`. Em SNG verifica subida de nível de blinds (`"Blinds Up!"`). | Ao menos 2 jogadores elegíveis com `stack > 0` disparam `startHand()`. |
| **`DEAL_POST_BLINDS`** | Rotaciona botão (`BTN`), define `SB`/`BB` (aplicando regra Heads-Up se `N === 2` ou Dead Button se houver eliminação), posta blinds (com all-in automático se `stack <= blind`), embaralha as 52 cartas via CSPRNG e distribui 2 *hole cards* para cada jogador ativo. Persiste snapshot imediatamente. | Transição imediata para `PREFLOP`. |
| **`PREFLOP`** | Define `currentBet = bigBlind`, `lastFullRaiseIncrement = bigBlind`, `actionIndex` no primeiro jogador após `BB` (ou no `BTN/SB` em Heads-Up). Processa comandos até fechar a ação. | `FOLD_WIN`, `ALL_IN_RUNOUT` ou `FLOP` (após queimar 1 carta e abrir 3 comunitárias). |
| **`FLOP`** | Zera `streetCommitted`, redefine `currentBet = 0`, `lastFullRaiseIncrement = bigBlind`. Ação começa no primeiro ativo não-all-in à esquerda do `BTN`. | `FOLD_WIN`, `ALL_IN_RUNOUT` ou `TURN` (queima 1 carta, abre 4ª comunitária). |
| **`TURN`** | Mesmas regras de reset de rodada do Flop; abre a 4ª carta comunitária. | `FOLD_WIN`, `ALL_IN_RUNOUT` ou `RIVER` (queima 1 carta, abre 5ª comunitária). |
| **`RIVER`** | Mesmas regras de reset de rodada; abre a 5ª e última carta comunitária. | `FOLD_WIN` ou `SHOWDOWN`. |
| **`ALL_IN_RUNOUT`** | Ocorre quando todos os jogadores restantes (ou todos exceto 1) estão `"All-In"`. Revela imediatamente as cartas fechadas dos jogadores envolvidos no pote e abre as streets restantes (Flop/Turn/River) com pausas dramáticas para a UI. | Quando as 5 cartas do board estiverem reveladas, avança para `SHOWDOWN`. |
| **`FOLD_WIN`** | Todos os oponentes deram `"Fold"`, restando 1 sobrevivente. Devolve eventual *uncalled bet* e prepara entrega do pote sem expor cartas do vencedor. | Transição direta para `SETTLEMENT`. |
| **`SHOWDOWN`** | Avalia o `Best 5 of 7` de cada jogador não-desistente (`!folded`), resolve o algoritmo de `Main Pot` + `Side Pots`, identifica vencedores e `Split Pots` com atribuição do *odd chip*. | Transição para `SETTLEMENT`. |
| **`SETTLEMENT`** | Credita os valores ganhos nos `stack` dos vencedores, emite eventos visuais de distribuição de fichas, registra métricas básicas (`Hands Played`, `Wins`, `Biggest Pot`, `Best Hand`, `Win Streak`) e marca eliminados com `stack === 0`. | Transição para `HAND_OVER`. |
| **`HAND_OVER`** | Limpa flags temporárias da mão (`folded`, `allIn`, `holeCards`), calcula colocações de eliminados em SNG. | `TOURNAMENT_END` se `activePlayers.length === 1` em SNG; caso contrário volta a `IDLE`. |
| **`TOURNAMENT_END`** | Consolida pódio final (`"1st Place"`, `"2nd Place"`, etc.), credita prêmio no bankroll do jogador humano se aplicável e registra `"Tournaments Won"`. | Fim da sessão Sit & Go (`"Play Again"` / `"Leave Table"`). |

### 5.3 Critério Exato de Encerramento de Rodada de Apostas

Uma street (`PREFLOP`, `FLOP`, `TURN`, `RIVER`) só avança quando **todas** as condições abaixo forem satisfeitas:

1. Ou resta apenas 1 jogador com `!folded` (dispara **`FOLD_WIN`**).
2. Ou todos os jogadores com `!folded && !allIn && stack > 0`:
   - já agiram desde o último *full raise* (`hasActedThisStreet === true`), **E**
   - possuem `streetCommitted === currentBet`.
3. Se após o encerramento da rodada existir **$\le 1$ jogador com `!folded && !allIn`** (e ao menos 2 jogadores com `!folded`):
   - Se `street !== 'RIVER'`, a máquina transiciona para **`ALL_IN_RUNOUT`**.
   - Se `street === 'RIVER'`, a máquina vai direto para **`SHOWDOWN`**.

> [!IMPORTANT]
> **Caso clássico do `"Big Blind Option"` no Pré-Flop**: mesmo que todos deem apenas `"Call"` até o `BB` (`streetCommitted === bigBlind === currentBet`), o `BB` começa a mão com `hasActedThisStreet = false`. Portanto, a ação nunca fecha antes do `BB` ter sua vez de dar `"Check"` ou `"Raise"`.

---

## 6. Regras Matemáticas de Apostas (No-Limit Betting)

### 6.1 Variáveis de Controle da Rodada

Para cada street, a engine mantém:
- `currentBet`: maior aposta total realizada por algum jogador **nesta street** (`bigBlind` no início do `PREFLOP`; `0` no início do Pós-Flop).
- `lastFullRaiseIncrement`: valor do último incremento válido (inicia em `bigBlind` em todas as streets).
- Para cada jogador $p$:
  - `p.stack`: fichas disponíveis atrás (*behind*).
  - `p.streetCommitted`: fichas já colocadas no pote nesta street.
  - `p.totalCommitted`: total acumulado nas streets da mão inteira.
  - `p.hasActedThisStreet`: booleano resetado para `false` no início da street e **resetado para `false` nos demais jogadores somente quando ocorre um *Full Raise***.

### 6.2 Limites Legais (`LegalActionBounds`)

Dado um jogador $p$ no seu turno:

$$\text{toCall} = \max(0, \text{currentBet} - p.\text{streetCommitted})$$

1. **`"Check"`**: disponível somente se $\text{toCall} = 0$.
2. **`"Fold"`**: disponível somente se $\text{toCall} > 0$ (na UI do Suited Poker, não permitimos `"Fold"` acidental quando `"Check"` é gratuito).
3. **`"Call"`**: disponível se $\text{toCall} > 0$.
   - Quantia adicional a pagar: $\text{callDelta} = \min(\text{toCall}, p.\text{stack})$.
   - Se $p.\text{stack} \le \text{toCall}$, o comando executa `"Call"` colocando o jogador em estado **`"All-In"`**.
4. **`"Bet"`** (quando $\text{currentBet} = 0$ no Pós-Flop e $p.\text{stack} > 0$):
   - $\text{minBet} = \min(\text{bigBlind}, p.\text{stack})$
   - $\text{maxBet} = p.\text{stack}$
5. **`"Raise"`** (quando $\text{currentBet} > 0$):
   - Valor máximo total na street que $p$ pode atingir:
     $$\text{maxRaiseTo} = p.\text{streetCommitted} + p.\text{stack}$$
   - Se $\text{maxRaiseTo} \le \text{currentBet}$: o jogador **não pode** aumentar (`canRaise = false`); suas únicas opções são `"Fold"` ou `"Call"` (que será `"All-In"`).
   - Se $\text{maxRaiseTo} > \text{currentBet}$:
     - O aumento mínimo completo oficial é:
       $$\text{minFullRaiseTo} = \text{currentBet} + \text{lastFullRaiseIncrement}$$
     - Se $\text{maxRaiseTo} \ge \text{minFullRaiseTo}$: o jogador pode apostar qualquer inteiro no intervalo $[\text{minFullRaiseTo}, \text{maxRaiseTo}]$.
     - Se $\text{currentBet} < \text{maxRaiseTo} < \text{minFullRaiseTo}$: o jogador só pode realizar um **Short All-In** (`raiseTo = maxRaiseTo`), colocando todo o seu stack no centro.

### 6.3 Regra Oficial de *Short All-In* (Reabertura vs Não Reabertura)

A regra oficial de cassino / TDA (*Tournament Directors Association*) distingue aumentos completos de *Short All-Ins*:

Ao processar uma aposta/aumento cujo total na street passa a ser `newBet > currentBet`:

$$\text{raiseDelta} = \text{newBet} - \text{currentBet}$$

- **Caso A — Aumento Completo (*Full Raise*)**: `raiseDelta >= lastFullRaiseIncrement` (ou primeira aposta pós-flop quando `raiseDelta >= bigBlind`, ou *full-sized bet*):
  1. `lastFullRaiseIncrement = raiseDelta`
  2. `currentBet = newBet`
  3. **Reabre a ação**: para todo outro jogador $q \neq p$ com `!q.folded && !q.allIn`, define `q.hasActedThisStreet = false`.

- **Caso B — *Short All-In***: `0 < raiseDelta < lastFullRaiseIncrement` (o jogador foi `"All-In"` com fichas insuficientes para um aumento completo):
  1. `currentBet = newBet` (o preço para ficar na mão sobe para `newBet`).
  2. **`lastFullRaiseIncrement` NÃO é alterado** (permanece o incremento completo anterior!).
  3. **NÃO reabre a ação**: jogadores que já tinham `hasActedThisStreet === true` **mantêm `hasActedThisStreet = true`** apenas se `q.streetCommitted === currentBet`; como `currentBet` subiu, eles **recebem nova oportunidade apenas de `"Call"` ou `"Fold"`**, com **`canRaise` bloqueado** (`canRaiseThisTurn = false` se já agiram desde o último full raise!).

> [!WARNING]
> **Exemplo Numérico de Short All-In (Caso Crítico)**:  
> Blinds `50 / 100`. No Flop (`currentBet = 0`, `lastFullRaiseIncrement = 100`):  
> 1. **Jogador A** aposta `"Bet"` de `200` $\rightarrow$ `currentBet = 200`, `lastFullRaiseIncrement = 200`, `A.hasActed = true`.  
> 2. **Jogador B** dá `"Call"` de `200` $\rightarrow$ `B.hasActed = true`.  
> 3. **Jogador C** tem apenas `280` fichas e vai `"All-In"` (`newBet = 280`).  
>    - Como `raiseDelta = 280 - 200 = 80 < lastFullRaiseIncrement (200)`, trata-se de um **Short All-In**!  
>    - `currentBet` sobe para `280`, mas `lastFullRaiseIncrement` continua `200`.  
> 4. A ação volta para **Jogador A**: ele já agiu nesta street e não houve um *Full Raise* depois da sua última ação. Portanto, **A pode apenas dar `"Call"` de `80` ou `"Fold"`** — **NÃO pode dar `"Raise"`**.  
> 5. Se **Jogador B** também tiver mais fichas e a ação voltar para ele: B igualmente pode apenas `"Call"` de `80` ou `"Fold"`.  
> 6. *E se houvesse um Jogador D que ainda NÃO havia agido desde a aposta de A?* Como D tinha `hasActedThisStreet === false` antes do all-in de C, D mantém o direito normal de `"Raise"`, cujo mínimo será `currentBet (280) + lastFullRaiseIncrement (200) = 480`!

Para implementar isso de forma limpa e livre de bugs, basta armazenar em cada jogador um inteiro `actedAtRaiseGeneration: number` e na street um contador `fullRaiseGeneration: number` (incrementado somente em *Full Raises*). Um jogador pode dar `"Raise"` no seu turno se e somente se `player.actedAtRaiseGeneration < street.fullRaiseGeneration` e `maxRaiseTo > currentBet`.

### 6.4 Cap de Stack Efetivo e Presets na UI Portrait

Na interface do **Suited Poker** (orientação Portrait, operável com o polegar):
- O controle de apostas exibe atalhos rápidos contextuais (ex: `"Min"`, `"1/2 Pot"`, `"Pot"`, `"All-In"` no pós-flop; `"2.5x"`, `"3x"`, `"Pot"`, `"All-In"` no pré-flop) além de um slider contínuo.
- **Arredondamento do Slider**: valores intermediários do slider são arredondados para múltiplos de `smallBlind` (ou `bigBlind` acima de `10 BB`), exceto quando o jogador arrasta até o topo máximo (`"All-In"`), que seleciona o valor exato `maxRaiseTo`.
- **Uncalled Bet (Aposta Não Coberta)**: se um jogador aposta mais fichas do que todos os oponentes combinados podem pagar, ao final da rodada (antes do `ALL_IN_RUNOUT` ou no `SHOWDOWN`), a parcela excedente não igualada por nenhum oponente é devolvida imediatamente ao stack do agressor.

---

## 7. Algoritmo de Side Pots e Split Pots

Quando múltiplos jogadores vão `"All-In"` com stacks diferentes, a engine constrói o `"Main Pot"` e zero ou mais `"Side Pots"` de maneira estritamente determinística utilizando o campo `totalCommitted` acumulado ao longo de toda a mão.

### 7.1 Passo a Passo do Algoritmo `buildPots()`

1. **Identificar contribuidores**: selecionar todos os jogadores com `totalCommitted > 0` (inclusive os que deram `"Fold"`, pois suas fichas mortas fazem parte dos potes!).
2. **Devolver *Uncalled Bet***:
   - Encontre o jogador com o maior `totalCommitted` (`max1`) e o segundo maior `totalCommitted` (`max2`, incluindo jogadores que deram fold).
   - Se apenas **1 jogador** possui `totalCommitted === max1` e `max1 > max2`: a diferença `uncalled = max1 - max2` não foi igualada por ninguém; devolva `uncalled` imediatamente ao `stack` desse jogador e reduza seu `totalCommitted` para `max2`.
3. **Coletar níveis únicos crescentes de investimento** $L_1 < L_2 < \dots < L_m$ entre os jogadores **não-desistentes (`!folded`)** (ou de todos os contribuidores, seguido de filtro/mesclagem). Utilizar os níveis únicos dos contribuidores totais e depois **mesclar potes adjacentes com o mesmo conjunto de elegíveis** garante que *dead money* de jogadores folded acima ou abaixo de um all-in seja contabilizado exatamente no pote correto!
4. **Fatiar cada nível** ($prev = 0$):
   - Para cada nível $L_k$:
     - $\text{sliceHeight} = L_k - prev$
     - Para cada jogador $p$ com `p.totalCommitted > prev`:
       - $\text{taken} = \min(\text{sliceHeight}, p.\text{totalCommitted} - prev)$
       - $\text{sliceAmount} += \text{taken}$
       - Se `!p.folded`, adicione `p.seatIndex` à lista `eligibleSeats` dessa fatia.
     - Avance $prev = L_k$.
5. **Mesclar e nomear**:
   - Se uma fatia tem apenas `eligibleSeats.length === 0` (impossível após passo 2 se houver $\ge 1$ jogador `!folded`, mas caso todos restantes tenham dado fold antes, o último sobrevivente ganha em `FOLD_WIN`) ou `eligibleSeats.length === 1`: se `eligibleSeats.length === 1`, trata-se de excesso não igualado contra jogadores folded — devolva `sliceAmount` ao único elegível (regra: ninguém pode ganhar um side pot disputando consigo mesmo!).
   - Se a fatia atual tem exatamente o **mesmo conjunto `eligibleSeats`** do pote anterior (ex: ocorreu porque um jogador folded tinha um nível intermediário de `totalCommitted`), some `sliceAmount` ao pote anterior em vez de criar um side pot redundante.
   - O primeiro pote resultante recebe label `"Main Pot"`; os seguintes recebem `"Side Pot"` (`Side Pot 1`, `Side Pot 2`, etc.).

```typescript
export interface Pot {
  id: string;
  label: 'Main Pot' | 'Side Pot';
  amount: number;
  eligibleSeatIndices: number[];
}

export function buildPots(players: SeatState[]): { pots: Pot[]; uncalledRefunds: Map<number, number> } {
  const uncalledRefunds = new Map<number, number>();
  const contributors = players
    .filter((p) => p.totalCommitted > 0)
    .map((p) => ({ ...p }));

  if (contributors.length === 0) return { pots: [], uncalledRefunds };

  // 1. Coleta níveis únicos crescentes de totalCommitted
  const levels = Array.from(new Set(contributors.map((c) => c.totalCommitted))).sort((a, b) => a - b);

  const rawPots: Pot[] = [];
  let prev = 0;

  for (const level of levels) {
    const height = level - prev;
    let sliceAmount = 0;
    const eligible: number[] = [];

    for (const c of contributors) {
      if (c.totalCommitted > prev) {
        sliceAmount += Math.min(height, c.totalCommitted - prev);
        if (!c.folded) {
          eligible.push(c.seatIndex);
        }
      }
    }

    prev = level;

    if (sliceAmount <= 0) continue;

    // Se apenas 1 jogador não-folded é elegível (uncalled bet), devolve ao próprio jogador
    if (eligible.length === 1) {
      const owner = eligible[0];
      uncalledRefunds.set(owner, (uncalledRefunds.get(owner) ?? 0) + sliceAmount);
      continue;
    }

    if (eligible.length === 0) continue;

    // Mescla com o pote anterior se os elegíveis forem idênticos
    const lastPot = rawPots[rawPots.length - 1];
    if (
      lastPot &&
      lastPot.eligibleSeatIndices.length === eligible.length &&
      lastPot.eligibleSeatIndices.every((seat, idx) => seat === eligible[idx])
    ) {
      lastPot.amount += sliceAmount;
    } else {
      rawPots.push({
        id: `pot_${rawPots.length}`,
        label: rawPots.length === 0 ? 'Main Pot' : 'Side Pot',
        amount: sliceAmount,
        eligibleSeatIndices: eligible,
      });
    }
  }

  return { pots: rawPots, uncalledRefunds };
}
```

### 7.2 Exemplo Numérico Completo (4 Jogadores com Stacks Diferentes + Fold)

Considere uma mesa `4-max` (`BTN` = Assento `0`), onde ao chegar no `"Showdown"` os investimentos totais (`totalCommitted`) foram:
- **Assento 0 (`BTN`)**: `100` fichas (All-In pré-flop, `!folded`)
- **Assento 1 (`SB`)**: `200` fichas (investiu no Flop e deu **`"Fold"`** no Turn!)
- **Assento 2 (`BB`)**: `350` fichas (All-In no Turn, `!folded`)
- **Assento 3 (`CO`)**: `600` fichas (pagou o Turn e apostou sozinho no River sem ser pago, `!folded`)

**Passo a passo de `buildPots()`**:
- Níveis únicos de `totalCommitted`: `[100, 200, 350, 600]`.
1. **Nível `100`** (`prev = 0`, altura `100`):
   - Todos os 4 contribuíram `100` $\rightarrow$ `sliceAmount = 400`.
   - Elegíveis (`!folded`): `[0, 2, 3]` (`Assento 1` deu Fold!).
   - Cria **`Main Pot`**: `400` fichas, elegíveis `[0, 2, 3]`.
2. **Nível `200`** (`prev = 100`, altura `100`):
   - Assentos `1, 2, 3` contribuíram `100` cada $\rightarrow$ `sliceAmount = 300`.
   - Elegíveis (`!folded`): `[2, 3]`.
   - Cria **`Side Pot`** (`pot_1`): `300` fichas, elegíveis `[2, 3]`.
3. **Nível `350`** (`prev = 200`, altura `150`):
   - Assentos `2, 3` contribuíram `150` cada $\rightarrow$ `sliceAmount = 300`.
   - Elegíveis (`!folded`): `[2, 3]` (idêntico ao `pot_1`!).
   - **Mescla com `pot_1`**: `Side Pot` passa a ter $300 + 300 = \mathbf{600}$ fichas, elegíveis `[2, 3]`.
4. **Nível `600`** (`prev = 350`, altura `250`):
   - Apenas o Assento `3` contribuiu `250` $\rightarrow$ `sliceAmount = 250`.
   - Elegíveis (`!folded`): `[3]` (`length === 1`).
   - **Uncalled Bet**: as `250` fichas são devolvidas diretamente ao stack do **Assento 3 (`CO`)**!

**Resultado Final Auditado**:
- Devolução imediata ao `CO`: `250`
- **`Main Pot`**: `400` (disputado por `0`, `2`, `3`)
- **`Side Pot`**: `600` (disputado por `2`, `3`)
- Soma conservada: $250 + 400 + 600 = 1,250 = 100 + 200 + 350 + 600$ (exato!).

### 7.3 Resolução de Split Pots e Regra Oficial do *Odd Chip*

Para cada pote (`Main Pot` e cada `Side Pot`) independentemente:
1. Calcule o `bestScore = max(handScore[seat])` entre os `seat` presentes em `pot.eligibleSeatIndices`.
2. Todos os assentos elegíveis com `handScore === bestScore` são os `winners` daquele pote.
3. Se `winners.length === 1`, o vencedor recebe `pot.amount` integralmente.
4. Se `winners.length > 1` (**`"Split Pot"`**):
   - Parte inteira igual para cada vencedor:
     $$\text{baseShare} = \left\lfloor \frac{\text{pot.amount}}{\text{winners.length}} \right\rfloor$$
   - Resto indivisível (*Odd Chips*):
     $$\text{remainder} = \text{pot.amount} \bmod \text{winners.length}$$
   - **Regra Oficial do *Odd Chip***: ordene a lista `winners` em **sentido horário começando pelo primeiro assento estritamente à esquerda do `"Dealer"` (`BTN`)** (`(seat - buttonSeat - 1 + maxSeats) % maxSeats` crescente). Entregue `+1` ficha para cada um dos primeiros `remainder` vencedores dessa lista ordenada.
   - *(Em Heads-Up, como `BTN === SB`, o primeiro assento à esquerda do botão é o `"Big Blind"`, portanto o `BB` sempre recebe o odd chip em caso de empate).*

---

## 8. Avaliador de Mãos de 7 Cartas (*Best 5 of 7*)

Um avaliador rápido e livre de alocações é fundamental porque:
- Na resolução de Showdown ele avalia até 6 jogadores instantaneamente;
- Nos testes de balanceamento de **100.000 mãos** e nos cálculos da IA (simulações/equidade), milhões de avaliações precisam executar em poucos segundos na engine TypeScript.

### 8.1 Hierarquia Oficial das 10 Mãos (UI EN-US)

| Categoria ID | Nome Oficial na UI (EN-US) | Descrição e Critério de Desempate (PT-BR) | Exemplo Canônico |
| :---: | :--- | :--- | :--- |
| **`9`** *(UI)* / `8` *(SF)* | `"Royal Flush"` | Sequência `A-K-Q-J-T` do mesmo naipe (invencível; empate sempre resulta em `"Split Pot"`). | `As Ks Qs Js Ts` |
| **`8`** | `"Straight Flush"` | 5 cartas em sequência do mesmo naipe. Desempate pela carta mais alta (`5-high` no *Wheel* `5-4-3-2-A`). | `9h 8h 7h 6h 5h` |
| **`7`** | `"Four of a Kind"` | Quadra + 1 kicker. Desempate: rank da quadra $\rightarrow$ kicker. | `Qc Qd Qh Qs Ah` |
| **`6`** | `"Full House"` | Trinca + Par. Desempate: rank da trinca $\rightarrow$ rank do par. | `Ks Kd Kh 4c 4s` |
| **`5`** | `"Flush"` | 5 cartas do mesmo naipe não sequenciais. Desempate da maior até a 5ª carta. | `Ad Jd 9d 6d 2d` |
| **`4`** | `"Straight"` | 5 cartas sequenciais de naipes mistos (`A-K-Q-J-T` maior; `5-4-3-2-A` menor). | `8c 7d 6h 5s 4c` |
| **`3`** | `"Three of a Kind"` | Trinca + 2 kickers distintos. Desempate: trinca $\rightarrow$ 1º kicker $\rightarrow$ 2º kicker. | `7s 7h 7d Ac Ts` |
| **`2`** | `"Two Pair"` | Dois pares + 1 kicker. Desempate: par maior $\rightarrow$ par menor $\rightarrow$ kicker. | `Jh Jc 5d 5s Kc` |
| **`1`** | `"One Pair"` | Um par + 3 kickers. Desempate: par $\rightarrow$ 1º $\rightarrow$ 2º $\rightarrow$ 3º kicker. | `Tc Th As 9d 4c` |
| **`0`** | `"High Card"` | Nenhuma combinação acima. Desempate lexicográfico das 5 cartas mais altas. | `Ah Qs 9d 6c 3h` |

### 8.2 Algoritmo Bitwise Zero-Alocação (`evaluate7Cards`)

Em vez de gerar todas as $\binom{7}{5} = 21$ combinações a cada mão, o avaliador opera diretamente sobre **4 máscaras de bits de 13 bits (`suitMasks[0..3]`)** e contadores pré-alocados em módulo (`Uint8Array`), retornando um único inteiro de **24 bits (`HandScore`)**:

$$\text{HandScore} = (\text{category} \ll 20) \mid (r_1 \ll 16) \mid (r_2 \ll 12) \mid (r_3 \ll 8) \mid (r_4 \ll 4) \mid r_5$$

Como cada rank $r_i \in [0, 12]$ cabe em exatos **4 bits (nibble)** e $\text{category} \in [0, 8]$ cabe em **4 bits**, qualquer comparação entre duas mãos resume-se a uma única subtração inteira **`scoreA - scoreB`**!

#### Tabelas Pré-Computadas em Tempo de Carga (`~32 KB`)

Na inicialização do módulo (uma única vez no startup):
1. **`POPCOUNT_13[8192]`**: quantidade de bits ligados de `0..8191`.
2. **`STRAIGHT_HIGH[8192]`**: dado um bitmask de 13 bits de ranks presentes, retorna o índice `rank` (`3..12`, onde `3` = carta `5` no *Wheel* `A-5-4-3-2` e `12` = `Ace` em `A-K-Q-J-T`) da **maior sequência** encontrada, ou `-1` se não houver sequência.
3. **`TOP5_SCORE[8192]`**: dado um bitmask com $\ge 5$ bits ligados, retorna os 20 bits empacotados `(r1<<16)|(r2<<12)|(r3<<8)|(r4<<4)|r5` dos **5 maiores bits ligados** em $O(1)$!

#### Fluxo de Avaliação Direta em 7 Cartas

1. **Preencher `suitMasks[0..3]` e `rankCounts[0..12]`** em um único loop sobre as 7 cartas:
   - `suitMasks[suit] |= (1 << rank)`
   - `rankCounts[rank]++`
   - `allRanksMask |= (1 << rank)`
2. **Checar Flush / Straight Flush / Royal Flush**:
   - Se algum naipe $s$ tiver `POPCOUNT_13[suitMasks[s]] >= 5` (em 7 cartas, no máximo 1 naipe pode ter $\ge 5$ cartas!):
     - `sfHigh = STRAIGHT_HIGH[suitMasks[s]]`
     - Se `sfHigh >= 0`: retorna `(8 << 20) | (sfHigh << 16)` (**`"Straight Flush"`**, ou **`"Royal Flush"`** na exibição UI se `sfHigh === 12`!).
     - Senão: armazena o resultado candidato **`Flush`**: `(5 << 20) | TOP5_SCORE[suitMasks[s]]` (lembrando que em 7 cartas, se existir `"Four of a Kind"` ou `"Full House"` além de Flush — impossível para ambos coexistirem com 5 cartas do mesmo naipe no baralho padrão de 1 cópia por carta! Pois 5 cartas do mesmo naipe só deixam 2 cartas restantes para pares, tornando Quadra/Full House matematicamente impossíveis quando há Flush!). Portanto, **`Flush` é imediato e definitivo**!
3. **Agrupar Multiplicidades de Ranks** (percorrendo `rank = 12` até `0` em ordem decrescente):
   - Registrar até o maior `quadRank`, `tripsRanks` (até 2 trincas possíveis em 7 cartas!), `pairRanks` (até 3 pares possíveis!) e `singleRanks`.
4. **Resolver por Prioridade Descendente**:
   - **`Four of a Kind`** (`quadRank >= 0`): maior kicker entre todas as outras cartas (`max(trips, pairs, singles)`).
   - **`Full House`** (`tripsRanks.length >= 2` ou `tripsRanks.length === 1 && pairRanks.length >= 1`): maior trinca + maior par restante (incluindo a 2ª trinca rebaixada a par!).
   - **`Straight`** (`STRAIGHT_HIGH[allRanksMask] >= 0`): retorna `(4 << 20) | (straightHigh << 16)`.
   - **`Three of a Kind`** (`tripsRanks.length === 1`): trinca + os 2 maiores singles.
   - **`Two Pair`** (`pairRanks.length >= 2`): 2 maiores pares + maior kicker entre o 3º par (se houver) e o maior single.
   - **`One Pair`** (`pairRanks.length === 1`): par + os 3 maiores singles.
   - **`High Card`**: `(0 << 20) | TOP5_SCORE[allRanksMask]`.

### 8.3 Extração Exata das *Best 5 Cards* para Destaque Visual na UI

No `"Showdown"`, o **Suited Poker** precisa destacar visualmente **exatamente as 5 cartas** que compõem a mão vencedora (escurecendo suavemente as 2 cartas não utilizadas, seja no board ou nas hole cards).

Como um `HandScore` numérico identifica unicamente a categoria e os 5 ranks decisivos, o seletor `extractBest5Cards(sevenCards, score)` reconstrói as 5 `CardId[]` de forma determinística:
- Para **`Royal Flush` / `Straight Flush`**: encontra o naipe com $\ge 5$ cartas e seleciona as 5 cartas daquele naipe com os ranks da sequência (`[high, high-1, ..., high-4]`, tratando o Ás como `rank 12` quando `high === 3`).
- Para **`Flush`**: seleciona as 5 cartas de maior rank dentro do naipe predominante.
- Para **`Straight`**: para cada um dos 5 ranks da sequência (do maior ao menor), escolhe 1 carta correspondente (dando preferência visual às `holeCards` do jogador em caso de empate de rank no board, para clareza didática!).
- Para **`Four of a Kind` / `Full House` / `Three of a Kind` / `Two Pair` / `One Pair` / `High Card`**: seleciona todas as cartas pertencentes às tuplas relevantes (quadra/trinca/pares) e completa até 5 cartas com os maiores kickers restantes (também priorizando `holeCards` apenas em desempate estético de cartas idênticas em rank quando não altera o score — embora em `Best 5` para kickers os ranks sejam únicos).

---

## 9. Casos de Borda (*Edge Cases*) e Resiliência Offline

### 9.1 Jogador Sem Fichas Suficientes para `Small Blind` ou `Big Blind`

- **Em `Cash Games`**:
  - Jogador com `stack === 0` no estado `IDLE` não recebe cartas e recebe o modal/sheet de `"Rebuy"` (humano) ou recompra/substituição automática (bot).
  - Jogador com $0 < \text{stack} < \text{BB}$ (ex: sobrou com `4` fichas numa mesa `5/10`) participa normalmente postando todo o seu stack (`stack = 0`, `allIn = true`, `blindAllIn = true`).
- **Em `Tournaments` (Sit & Go)**:
  - Todo jogador com $\text{stack} > 0$ participa obrigatoriamente até ser reduzido a `0`.
  - Se `stack <= SB` ou `stack <= BB`, posta o valor integral de `stack` e fica `"All-In"` imediatamente em `DEAL_POST_BLINDS`.
- **Regra Crítica do Pre-Flop quando o `BB` está All-In com menos de `1 BB`**:
  - Mesmo que o `BB` só tenha `40` fichas em um nível `50/100` (portanto `BB.streetCommitted = 40`), **`currentBet` e `lastFullRaiseIncrement` continuam inicializados como `100` (`1 BB` nominal da mesa)**!
  - Qualquer outro jogador que deseje dar `"Call"` pré-flop paga `100` (as `60` fichas excedentes formam automaticamente um `Side Pot` caso haja outro pagador, ou retornam como *Uncalled Bet* se apenas um jogador pagou o `BB` all-in).

### 9.2 Eliminação Simultânea em Torneios (Sit & Go)

Se dois ou mais jogadores são eliminados na **mesma mão** (por exemplo, 3 jogadores em all-in perdem no Showdown para um único oponente):
1. **Critério Primário — Stack Inicial da Mão (`startingHandStack`)**:
   - O jogador que entrou na mão com **mais fichas** recebe a **melhor colocação final** (ex: quem iniciou com `800` fica em `3rd Place`, quem iniciou com `450` fica em `4th Place`).
2. **Empate Exato de `startingHandStack`**:
   - Se dois jogadores começaram a mão com exatamente o mesmo stack e caíram juntos:
     - Ambos empatam na colocação e **dividem igualmente a soma dos prêmios** das posições ocupadas (ex: se empatam em `2º/3º` num SNG `6-max` que paga 65%/35%, dividem o prêmio de `2º` por `2`, com odd chip para o mais próximo à esquerda do botão).

### 9.3 Posicionamento do Botão na Eliminação em Torneio (*Dead Button Rule*)

Para evitar que um jogador pague o `"Big Blind"` duas vezes seguidas ou pule seu `"Big Blind"` quando alguém é eliminado:
- A engine utiliza a regra padrão **Forward-Moving Dead Button**:
  - A cada mão, o ponteiro do `"Big Blind"` avança exatamente para o **próximo jogador ativo** à esquerda do `"Big Blind"` anterior.
  - O `"Small Blind"` é atribuído ao assento imediatamente anterior ao novo `BB`; se o jogador que ocuparia esse assento acabou de ser eliminado, o `"Small Blind"` fica **vago (*Dead Small Blind*)** naquela mão e o `"Dealer"` (`BTN`) pode permanecer posicionado no assento vazio ou atrás do vácuo para preservar a rotação justa dos blinds.
- **Transição para Heads-Up (de 3 para 2 jogadores)**:
  - Quando a mesa cai de 3 para 2 sobreviventes, o jogador que **não** foi o `"Big Blind"` na última mão (ou o próximo na rotação após o último BB) assume o `"Big Blind"`, e o outro jogador torna-se o `"Dealer"` / `"Small Blind"`, garantindo continuidade justa sem dupla penalidade de BB.

### 9.4 Desconexão / Fechamento Abrupto do App no Meio da Mão

Como o **Suited Poker** é 100% single-player offline, o ciclo de vida mobile (usuário bloqueando a tela, recebendo ligação ou matando o app no iOS/Android) exige persistência resiliente:

1. **Snapshot Atômico (`GameStateSnapshot`)**:
   - Serializado e persistido localmente em SQLite/MMKV **após `DEAL_POST_BLINDS`** e **após cada ação validada** (`PlayerActionCommand` humano ou de bot), emitindo também um resumo `HandResultSummary` ao final de `SETTLEMENT`.
   - Inclui: `sessionId`, `mode`, `roomId`, `maxSeats`, `street`, `deckState` (`seed`, `shuffledOrder`, `cursor` já definidos no início da mão!), `seats` (com `stack`, `holeCards`, `totalCommittedInHand`), `communityCards`, `pots`, `dealerSeatIndex`, `blinds` (`level`, `handsPlayedAtLevel`, `handsPerLevel`) e `handNumber`.
2. **Prevenção de *Save-Scumming***:
   - Como `deckState.shuffledOrder` e as ações já executadas são gravados antes mesmo da decisão atual do jogador, fechar e reabrir o app **nunca** gera um novo Flop/Turn/River nem desfaz uma aposta já submetida.
3. **Recuperação ao Reabrir o App**:
   - No boot, se existir um `GameStateSnapshot` ativo em qualquer estado diferente de `IDLE` / `TOURNAMENT_END`:
     - O app restaura a mesa exatamente no ponto interrompido.
     - Se o turno atual pertencer a um bot, o agendador dispara novamente o `thinkDelay` curto e retoma o fluxo naturalmente.
     - Se o turno pertencer ao jogador humano, os botões de ação (`"Fold"`, `"Check"`, `"Call"`, `"Raise"`) reaparecem imediatamente com o estado exato da mão.

### 9.5 Walk no Pré-Flop e Mesas com Todos Foldando

- Se todos os jogadores até o `"Small Blind"` derem `"Fold"` pré-flop (incluindo o `SB`), o `"Big Blind"` vence automaticamente por **Walk (`FOLD_WIN`)**.
- O vencedor recebe o pote (`SB + BB`), suas 2 cartas fechadas permanecem ocultas na mesa (sem revelar ao oponente/bots), e a mão encerra limpamente em `SETTLEMENT` $\rightarrow$ `HAND_OVER`.
