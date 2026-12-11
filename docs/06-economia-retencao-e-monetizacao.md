# Suited Poker — Economia, Retenção e Monetização

> **Documento:** `06-economia-retencao-e-monetizacao.md`  
> **Produto:** Suited Poker  
> **Modelo Econômico:** 100% Free-to-Play (*Play Money*) | Zero Compra de Fichas | Monetização Ética via *Rewarded Ads* Opt-in + `Membership`

---

## 1. Princípios da Economia 100% Free-to-Play (*Play Money*)

A economia do **Suited Poker** existe para dar peso tático às decisões na mesa (*stakes*) e sustentar o senso de progressão entre as 6 salas canônicas — **nunca** para criar escassez punitiva ou pressionar o jogador a gastar dinheiro real.

### 1.1 Regras Inegociáveis e Conformidade de Lojas (App Store & Google Play)
1. **Zero Dinheiro Real em Qualquer Fluxo:** Não há depósitos, saques (*cash-out*), prêmios monetários, vales-presente, criptomoedas ou troca de fichas virtuais por bens do mundo real.
2. **Proibição de Venda Direta de Fichas:** Não existe compra *In-App Purchase (IAP)* de pacotes de fichas. As fichas são exclusivamente obtidas jogando ou por mecanismos gratuitos (*Rewards*, *Wheel*, *Missions & Achievements*).
3. **Transparência Regulatória (Apple App Store & Google Play Store):**
   - Declaração explícita na ficha da loja e em `Settings` / `House Rules` de que o app é um **jogo simulado de cartas sem apostas com dinheiro real** e que o sucesso no jogo não implica sucesso futuro em apostas reais.
   - Classificação etária adequada para simulação de jogos de cartas (*Simulated Gambling* nas diretrizes de questionário etário das lojas, mantendo conformidade integral por não haver aposta real nem compra de moeda apostável).
   - Probabilidades da `Wheel` exibidas de forma transparente dentro do próprio app.

---

## 2. Justificativa da Remoção de `Shop` e `Reels`

Inspirado no app *Offsuit Blackjack*, o **Suited Poker** preserva a organização em grade limpa no Menu Hub, porém **remove integralmente `Shop` e `Reels`**, consolidando o Menu Hub em uma grade simétrica **2×4 (8 itens)**:

| Linha | Coluna 1 | Coluna 2 | Coluna 3 | Coluna 4 |
| :---: | :---: | :---: | :---: | :---: |
| **1** | `Rewards` | `Wheel` | `Faces` | `Backs` |
| **2** | `Themes` | `Chips` | `Membership` | `Settings` |

### Por que `Shop` foi removido?
- **Coerência de Marca:** Vender pacotes de fichas contradiz a proposta de valor ("100% gratuito e sem pressão financeira").
- **Confiança do Usuário:** Sem loja de fichas, o jogador sabe que a dificuldade da IA e a distribuição das cartas nunca são manipuladas para induzir compras.
- **Cosméticos Desbloqueáveis por Mérito:** `Faces`, `Backs`, `Themes` e `Chips` são conquistados pela progressão de *Season*, `Missions & Achievements` ou desbloqueados via assinatura `Membership`.

### Por que `Reels` foi removido?
- **Pureza de Produto:** Um mini-jogo de caça-níquel (*slot machine*) dilui a proposta minimalista de poker e transforma o app em um cassino genérico.
- **Economia Focada na Mesa:** Toda recompensa extra fora da mesa é canalizada de forma limpa e previsível para `Rewards` e `Wheel`.

---

## 3. Fontes e Sumidouros de Fichas (*Sources & Sinks*)

Como o jogo é 100% single-player offline contra bots, não há transferência de fichas entre usuários reais; toda a economia gira em torno do **Player Bankroll** individual.

```mermaid
flowchart LR
    S1["Starting Bankroll (1,000 Chips)"] --> Bankroll["Player Bankroll"]
    S2["Daily Bonus (Day 1 to Day 7)"] --> Bankroll
    S3["Free Reload (500 Chips every 2h)"] --> Bankroll
    S4["Rewards: Watch Ad for Chips (Opt-in)"] --> Bankroll
    S5["Wheel: Daily Free Spin + Ad Spin"] --> Bankroll
    S6["Missions & Achievements Rewards"] --> Bankroll
    S7["Cash Game Winnings vs Bots"] --> Bankroll
    S8["Sit & Go Tournament Prizes"] --> Bankroll

    Bankroll --> K1["Cash Game Losses to Bots"]
    Bankroll --> K2["Tournament Buy-ins Lost"]
    Bankroll --> K3["Virtual Tournament Fee (5% to 10% in Mid/High Tiers)"]
```

### 3.1 Detalhamento das Fontes (*Sources*)
| Fonte (UI) | Valor / Mecânica | Cadência / Regra |
| :--- | :--- | :--- |
| **Starting Bankroll** | `1,000` fichas | Concedido uma única vez ao criar o perfil convidado inicial (`bubbly_cosmos`). |
| **Daily Bonus (`Rewards`)** | Dia 1: `500` → Dia 2: `750` → Dia 3: `1,000` → Dia 4: `1,500` → Dia 5: `2,000` → Dia 6: `3,000` → Dia 7: `5,000` | Progressivo em ciclo de 7 dias. Após o Dia 7, mantém `5,000` por dia consecutivo até eventual quebra da sequência. |
| **Free Reload (`Rewards`)** | `500` fichas | Recarga gratuita periódica disponível a cada **2 horas** (acionável manualmente em `Rewards` ou no fluxo de saldo baixo). |
| **Watch Ad for Chips (`Rewards`)** | Base `1,000` fichas (escala com o nível de *Season*: `1,000 + Level * 100`, teto de `6,000` por coleta) | Totalmente opt-in, limite de até `5` resgates por dia. Assinantes `Membership` coletam instantaneamente sem assistir ao anúncio. |
| **Daily Wheel (`Wheel`)** | `300` a `15,000` fichas (conforme segmento) | 1 giro gratuito a cada 24h + 1 giro bônus opt-in por *Rewarded Ad* (coleta direta com `Membership`). |
| **Missions & Achievements** | `250` a `25,000` fichas | Recompensas por completar Missões Diárias, Semanais e marcos permanentes na tela *Journey*. |
| **Cash Games & Tournaments** | Variável pelos potes / premiação | Principal motor orgânico de crescimento do bankroll conforme a habilidade do jogador supera a IA da sala. |

### 3.2 Detalhamento dos Sumidouros (*Sinks*)
1. **Perdas para os Bots em `Cash Games`:** Como a IA escala de `Rookie` até `Master`, jogadores que sobem de sala antes de dominar conceitos de posição, *pot odds* e blefe tendem a devolver fichas para a mesa.
2. **Buy-ins de `Tournaments` (Sit & Go):** Fichas comprometidas na inscrição do torneio; quem termina fora da zona de premiação (ex.: fora do Top 2 em `6-max`, ou 2º lugar em `2-max`/`3-max`) absorve o custo do buy-in.
3. **Taxa Virtual de Torneio (*Tournament Entry Fee* — Controle Inflacionário):**
   - Em **`Cash Games`**, o rake é **`0%`** no MVP para preservar a transparência absoluta do pote e não punir jogadores iniciantes.
   - Em **`Tournaments` (Sit & Go)** a partir da 3ª sala (`Downtown Cardroom` em diante), aplica-se uma taxa virtual explícita de **`5%` a `10%`** sobre o buy-in (ex.: `Buy-in 5,000 + 500 Fee`, exibido claramente antes da inscrição). Esse sumidouro controlado evita hiperinflação de fichas virtuais em contas antigas sem jamais afetar o jogador casual de `Cash Games`.

---

## 4. Política de Bankruptcy / Saldo Baixo (*Zero Lockout Guarantee*)

Se o jogador perder fichas a ponto de ficar com saldo total inferior ao *Min Buy-in* da menor sala (`Kitchen Table` = **`200` fichas**), o app aciona o fluxo de recuperação amigável **`Low Balance` / `Out of Chips`**, garantindo que **ninguém fique travado sem poder jogar**.

```mermaid
flowchart TD
    Check["Check Bankroll Before Table Join"] --> IsLow{"Bankroll < 200 Chips?"}
    IsLow -- "No" --> EnterTable["Join Kitchen Table or Eligible Room"]
    IsLow -- "Yes" --> Modal["Show Low Balance Sheet (No Pressure)"]
    
    Modal --> Opt1["Option 1: Claim Daily Bonus (If Available)"]
    Modal --> Opt2["Option 2: Claim Free Reload (500 Chips if 2h Ready)"]
    Modal --> Opt3["Option 3: Spin Daily Wheel (If Available)"]
    Modal --> Opt4["Option 4: Watch Ad for Chips (Opt-in or Instant via Membership)"]
    Modal --> Opt5["Option 5: Emergency Bailout (Instant 200 Chips if Cooldowns Active & No Ads Wanted)"]

    Opt1 --> ReCheck["Bankroll >= 200 Chips"]
    Opt2 --> ReCheck
    Opt3 --> ReCheck
    Opt4 --> ReCheck
    Opt5 --> ReCheck
    ReCheck --> EnterTable
```

### Regras da Política de Saldo Baixo
- **Prioridade Transparente:** O modal lista primeiro as fontes gratuitas sem anúncio já disponíveis (`Daily Bonus`, `Free Reload`, `Wheel`).
- **Garantia de Acesso Offline (`Emergency Bailout`):** Como o **Suited Poker** funciona 100% offline (por exemplo, em modo avião no metrô ou voo), se o jogador estiver com `< 200` fichas, o `Free Reload` estiver em cooldown **e** não houver conexão para carregar um *Rewarded Ad* (ou o jogador não quiser assistir ao anúncio), o sistema oferece o **`Emergency Bailout`** gratuito completando o saldo até **`200` fichas** (com limite anti-abuso apenas de só aparecer quando `bankroll < 200` e sem fichas em mesa ativa). Assim, o jogo **nunca** trava em modo offline.

---

## 5. Progressão das 6 Salas Canônicas (*Cash Games* & *Tournaments*)

As 6 salas canônicas estruturam a tela *Journey*. Para garantir flexibilidade sem frustração, o desbloqueio usa critério híbrido **OR (`Saldo Mínimo Recomendado` OU `Season Level` atingido)** — porém, para sentar-se à mesa, o jogador sempre precisa possuir ao menos o *Min Buy-in* daquela sala no bankroll atual.

| # | Sala (UI) | Blinds (`SB/BB`) | Min Buy-in (Cash) | Max Buy-in (100 BB) | Sit & Go Buy-in (6-max) | IA (Bot Tier) | Critério de Desbloqueio (*Journey*) |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `Kitchen Table` | `5/10` | `200` | `1,000` | `250` (0% fee) | `Rookie` | **Desbloqueada desde o início** (`Level 0`) |
| 2 | `Neighborhood Game` | `25/50` | `1,000` | `5,000` | `1,000` (0% fee) | `Casual` | `Season Level 3` **OU** `2,500` fichas de bankroll |
| 3 | `Downtown Cardroom` | `100/200` | `5,000` | `20,000` | `5,000 + 250` (5% fee) | `Regular` | `Season Level 8` **OU** `15,000` fichas de bankroll |
| 4 | `Velvet Lounge` | `500/1,000` | `25,000` | `100,000` | `25,000 + 1,500` (6% fee) | `Shark` | `Season Level 16` **OU** `75,000` fichas de bankroll |
| 5 | `High Roller Suite` | `2,500/5,000` | `150,000` | `500,000` | `150,000 + 12,000` (8% fee) | `Pro` | `Season Level 26` **OU** `400,000` fichas de bankroll |
| 6 | `Monte Carlo Private` | `25,000/50,000` | `1,500,000` | `5,000,000` | `1,000,000 + 100,000` (10% fee) | `Master` | `Season Level 38` **OU** `3,000,000` fichas de bankroll |

### Estrutura de Premiação nos Torneios Sit & Go
- **`2-max` (Heads-Up):** 1º lugar = `100%` da *Prize Pool*.
- **`3-max` / `4-max`:** 1º lugar = `70%` | 2º lugar = `30%`.
- **`5-max` / `6-max`:** 1º lugar = `65%` | 2º lugar = `35%`.

---

## 6. Sistema de *Seasons* Mensais & XP

Cada *Season* dura **1 mês calendário** (do dia 1 às `00:00` locais até o último dia do mês), mantendo cosméticos já conquistados permanentemente na conta e renovando a trilha de recompensas de **`Level 0` a `Level 50+`**.

### 6.1 Fórmula de Ganho de XP
O XP recompensa participação ativa e boas mãos sem incentivar cliques aleatórios de *all-in* pré-flop:

```text
XP_Mao = (XP_Base + Bonus_Vitoria + Bonus_Pote) * Multiplicador_Sala * Multiplicador_Membership
```

- **`XP_Base`:**
  - Fold pré-flop sem investir além dos blinds: `+5 XP` (evita farming passivo e não pune folds disciplinados).
  - Ver o Flop ou jogar mão pós-flop: `+12 XP`.
- **`Bonus_Vitoria`:** `+15 XP` ao vencer o pote (no showdown ou por fold dos oponentes).
- **`Bonus_Pote`:**
  - Pote vencido `>= 20 BB` e `< 50 BB`: `+20 XP`.
  - Pote vencido `>= 50 BB`: `+40 XP`.
- **`Bonus_Torneio` (ao encerrar um Sit & Go):**
  - Participação concluída: `+50 XP`.
  - Pódio (2º lugar em `3-max` a `6-max`): `+100 XP`.
  - Campeão (1º lugar): `+180 XP`.
- **`Multiplicador_Sala`:**
  - `Kitchen Table`: `1.0x` | `Neighborhood Game`: `1.15x` | `Downtown Cardroom`: `1.3x` | `Velvet Lounge`: `1.5x` | `High Roller Suite`: `1.75x` | `Monte Carlo Private`: `2.0x`.
- **`Multiplicador_Membership`:** `1.0x` (gratuito) ou **`1.25x`** (`+25% XP` para assinantes `Membership`).

### 6.2 Curva de Níveis (`Level 0` a `Level 50+`) e Recompensas Cosméticas

A curva cresce suavemente nos primeiros níveis (engajamento inicial na primeira sessão) e estabiliza em degraus consistentes até o nível `50`, com níveis bônus infinitos (`51+`) concedendo baús de fichas virtuais a cada `2,500 XP`.

| Marco de Nível | XP Necessário para o Próximo Nível | XP Acumulado | Recompensa Principal (UI) |
| :---: | :---: | :---: | :--- |
| `Level 0` → `1` | `100 XP` | `100 XP` | `500` fichas + Tema padrão `Abyss` já ativo |
| `Level 5` | `250 XP` | `900 XP` | `Faces`: `Minimalist Bold` + `1,000` fichas |
| `Level 10` | `400 XP` | `2,600 XP` | `Themes`: `Black` (OLED Pure) + `2,500` fichas |
| `Level 15` | `550 XP` | `5,100 XP` | `Backs`: `Carbon Weave` + `5,000` fichas |
| `Level 20` | `700 XP` | `8,400 XP` | `Themes`: `Horizon` + `Chips`: `Obsidian Clay` |
| `Level 25` | `900 XP` | `12,600 XP` | `Faces`: `Four-Color Pro` + `10,000` fichas |
| `Level 30` | `1,100 XP` | `17,800 XP` | `Themes`: `Haze` + `Backs`: `Geometric Gold` |
| `Level 35` | `1,300 XP` | `24,000 XP` | `Themes`: `Smolder` + `20,000` fichas |
| `Level 40` | `1,500 XP` | `31,200 XP` | `Chips`: `Monte Carlo Ceramic` + `35,000` fichas |
| `Level 45` | `1,750 XP` | `39,500 XP` | `Backs`: `Velvet Crest` + `50,000` fichas |
| `Level 50` | `2,000 XP` | `49,000 XP` | `Themes`: `Smoke` (Season Mastery) + `100,000` fichas |
| `Level 51+` | `2,500 XP` / nível | Contínuo | `Prestige Bonus`: `15,000` fichas por nível extra na Season |

### 6.3 Distribuição Completa dos 8 Temas Canônicos (`Themes`)
Todos os 8 temas canônicos do **Suited Poker** têm origem clara no ecossistema do produto:
1. `Abyss` — **Padrão inicial** (desbloqueado no `Level 0`).
2. `Black` — Desbloqueado no **`Level 10`** da *Season*.
3. `Horizon` — Desbloqueado no **`Level 20`** da *Season*.
4. `Haze` — Desbloqueado no **`Level 30`** da *Season*.
5. `Smolder` — Desbloqueado no **`Level 35`** da *Season*.
6. `Smoke` — Desbloqueado no **`Level 50`** da *Season* (ou conquista de longo prazo em versões futuras).
7. `Twilight` — Exclusivo **`Membership`** (desbloqueio imediato enquanto assinante).
8. `Ember` — Exclusivo **`Membership`** (desbloqueio imediato enquanto assinante).

---

## 7. Sistema de Missões Diárias/Semanais e Conquistas (`Missions & Achievements`)

Acessível diretamente na tela *Journey* junto com *Season* e as 6 salas, o sistema oferece objetivos claros de curto, médio e longo prazo.

### 7.1 Missões Diárias (*Daily Missions* — Sorteio de 3 por dia)
| # | Título na UI (EN-US) | Objetivo (PT-BR) | Recompensa |
| :---: | :--- | :--- | :--- |
| 1 | `Warm-Up Session` | Jogar `15` mãos em qualquer sala de *Cash Game*. | `+150 XP` + `500` fichas |
| 2 | `Flop Explorer` | Ver o *Flop* em `10` mãos diferentes. | `+150 XP` + `500` fichas |
| 3 | `First Blood` | Vencer `5` mãos hoje. | `+200 XP` + `750` fichas |
| 4 | `Showdown Winner` | Vencer `3` mãos chegando até o *Showdown*. | `+250 XP` + `1,000` fichas |
| 5 | `Pocket Rockets` | Receber ou vencer uma mão com pelo menos um par formado (`One Pair` ou melhor). | `+180 XP` + `600` fichas |
| 6 | `Heads-Up Duel` | Jogar `10` mãos em uma mesa `2-max`. | `+200 XP` + `800` fichas |
| 7 | `Full Ring Focus` | Jogar `12` mãos em uma mesa `6-max`. | `+220 XP` + `900` fichas |
| 8 | `Pot Builder` | Vencer um pote de pelo menos `20 Big Blinds`. | `+250 XP` + `1,200` fichas |
| 9 | `Quick Sit & Go` | Completar `1` torneio *Sit & Go* em qualquer posição. | `+300 XP` + `1,500` fichas |
| 10 | `Calculated Aggression` | Aplicar `Raise` ou `Bet` que resulte em vitória sem *Showdown* `3` vezes. | `+250 XP` + `1,000` fichas |

### 7.2 Missões Semanais (*Weekly Missions* — Ativas durante a semana inteira)
| # | Título na UI (EN-US) | Objetivo (PT-BR) | Recompensa |
| :---: | :--- | :--- | :--- |
| 1 | `Weekly Grinder` | Jogar `150` mãos durante a semana. | `+1,000 XP` + `5,000` fichas |
| 2 | `Table Dominant` | Vencer `45` mãos em *Cash Games* ou *Tournaments*. | `+1,200 XP` + `6,500` fichas |
| 3 | `Tournament Contender` | Alcançar o 1º ou 2º lugar em `3` torneios *Sit & Go*. | `+1,500 XP` + `8,000` fichas |
| 4 | `Monster Hand` | Formar `Full House` ou mão superior (`Four of a Kind`, `Straight Flush`, `Royal Flush`) `2` vezes. | `+1,400 XP` + `7,500` fichas |
| 5 | `Climbing the Stakes` | Vencer `15` mãos na sala `Downtown Cardroom` ou superior. | `+1,600 XP` + `10,000` fichas |
| 6 | `All-In Survivor` | Vencer `5` situações de *All-In* pré-flop ou pós-flop sem ser eliminado. | `+1,300 XP` + `7,000` fichas |

### 7.3 Conquistas Permanentes (*Achievements*)
| # | Título na UI (EN-US) | Critério de Desbloqueio (PT-BR) | Recompensa |
| :---: | :--- | :--- | :--- |
| 1 | `First Hand Dealt` | Concluir a primeira mão no **Suited Poker**. | `+100 XP` + `500` fichas |
| 2 | `Kitchen Graduate` | Vencer `25` mãos na sala `Kitchen Table`. | `+300 XP` + `1,500` fichas |
| 3 | `Neighborhood Regular` | Vencer `50` mãos na sala `Neighborhood Game`. | `+500 XP` + `3,000` fichas |
| 4 | `Downtown Hustler` | Vencer `50` mãos na sala `Downtown Cardroom`. | `+800 XP` + `6,000` fichas |
| 5 | `Velvet Shark` | Vencer `50` mãos na sala `Velvet Lounge`. | `+1,200 XP` + `12,000` fichas |
| 6 | `High Roller Club` | Vencer `50` mãos na sala `High Roller Suite`. | `+1,800 XP` + `25,000` fichas |
| 7 | `Monte Carlo Legend` | Vencer `25` mãos na sala `Monte Carlo Private` contra a IA `Master`. | `+3,000 XP` + `50,000` fichas + `Backs`: `Monte Carlo Noir` |
| 8 | `Sit & Go Champion` | Vencer `10` torneios *Sit & Go* (1º lugar). | `+1,500 XP` + `15,000` fichas + `Chips`: `Champion Gold Rim` |
| 9 | `Royal Blood` | Formar um `Royal Flush` em uma mão válida. | `+5,000 XP` + `25,000` fichas + `Faces`: `Royal Crown Edition` |
| 10 | `Four of a Kind` | Formar uma quadra (`Four of a Kind`) em *Showdown*. | `+1,000 XP` + `8,000` fichas |
| 11 | `Seven-Day Habit` | Completar um ciclo inteiro de 7 dias no `Daily Bonus`. | `+1,000 XP` + `5,000` fichas |
| 12 | `Veteran of the Felt` | Alcançar a marca de `1,000` mãos jogadas no perfil. | `+2,500 XP` + `20,000` fichas |

---

## 8. Mecânica de `Wheel`, `Rewards` e `Membership`

### 8.1 `Wheel` (Roleta Diária Transparente)
- **Acesso:** 1 giro gratuito (`Free Spin`) a cada 24 horas + 1 giro adicional opcional (`Bonus Spin`) via *Rewarded Ad* (coletado sem anúncio por assinantes `Membership`).
- **Transparência:** Um botão `Odds` exibe exatamente as probabilidades de cada um dos 8 segmentos antes de girar:

| Segmento | Prêmio (UI) | Probabilidade |
| :---: | :--- | :---: |
| 1 | `300 Chips` | `25.0%` |
| 2 | `500 Chips` | `25.0%` |
| 3 | `750 Chips` | `18.0%` |
| 4 | `1,000 Chips` | `14.0%` |
| 5 | `1,500 Chips` | `9.0%` |
| 6 | `3,000 Chips` | `5.0%` |
| 7 | `5,000 Chips` | `3.0%` |
| 8 | `15,000 Chips (Jackpot)` | `1.0%` |
| **Total** | **EV esperado por giro = `1,085` fichas** | **`100.0%`** |

### 8.2 `Rewards` (Hub de Recompensas Gratuitas)
Tela limpa com 3 cartões empilhados sem banners invasivos:
1. **`Daily Bonus`:** Trilha visual de `Day 1` a `Day 7` com estado do resgate de hoje.
2. **`Free Reload`:** Botão `Claim 500 Chips` com barra regressiva de `2h 00m` após o resgate.
3. **`Watch Ad for Chips`:** Botão opt-in exibindo exatamente quantas fichas serão entregues antes de reproduzir o vídeo premiado (ou `Instant Claim` se `Membership` ativo).

### 8.3 `Membership` (Assinatura VIP Ética e Não-Intrusiva)
A assinatura `Membership` é a única oferta recorrente do aplicativo, processada exclusivamente via **Apple StoreKit** (iOS) e **Google Play Billing** (Android), sem jamais vender fichas diretamente.

- **Planos sugeridos:** Mensal (`Monthly`) e Anual (`Annual` com desconto).
- **Benefícios incluídos:**
  1. **Coleta Direta sem Anúncios (`Ad-Free Rewards`):** Remove os anúncios em vídeo de `Watch Ad for Chips` (`Rewards`) e do giro extra da `Wheel` — o jogador clica e recebe a recompensa imediatamente.
  2. **Acelerador de Progressão (`+25% Season XP`):** Aplicado automaticamente ao final de cada mão, torneio e missão.
  3. **Cosméticos Exclusivos (`VIP Collection`):** Acesso imediato aos temas `Twilight` e `Ember`, além de conjuntos exclusivos em `Faces`, `Backs` e `Chips` enquanto a assinatura estiver ativa.
- **Limites éticos:** Não concede vantagem nas cartas distribuídas (RNG 100% imparcial), não altera o comportamento da IA e **nunca** injeta pacotes pagos de fichas no bankroll.
