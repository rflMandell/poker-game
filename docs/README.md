# Suited Poker — Documentação Oficial do Projeto

> **Documentação completa do jogo *Suited Poker*** — um aplicativo de poker *dark mode* ultra-minimalista, *mobile-first* (iOS + Android), 100% *Free-to-Play* (*Play Money*) e focado em partidas rápidas offline contra inteligência artificial, inspirado na estética tátil e limpa do vídeo-template **Offsuit Blackjack**.

---

## 1. Visão Executiva

| Atributo | Decisão Canônica do Projeto |
| :--- | :--- |
| **Nome do App** | **Suited Poker** |
| **Idioma da Documentação** | Português do Brasil (`PT-BR`) |
| **Idioma da Interface (UI)** | Inglês (`EN-US`) — todos os botões, telas, menus e termos de poker |
| **Plataformas** | Cross-platform **iOS + Android** (React Native + Expo, TypeScript) |
| **Orientação de Tela** | **Retrato (`Portrait`)** como experiência principal (1 mão) + suporte responsivo a **Paisagem (`Landscape`)** |
| **Variante e Formatos (MVP)** | **No-Limit Texas Hold'em** tradicional; modos **`Cash Game`** e **`Tournament`** (Sit & Go offline); mesas de **`2` a `6` jogadores** |
| **Modo de Jogo** | **100% single-player offline contra bots (IA)** no MVP (sem chat na mesa) |
| **Recursos Futuros (`"Coming soon!"`)** | `Omaha (PLO)`, `Short Deck`, `Spin & Go`, `Private Tables`, `Online Multiplayer` |
| **Economia e Monetização** | **100% Free-to-Play (`Play Money`)** — sem dinheiro real; `Shop` e `Reels` **removidos**; recarga gratuita periódica + bônus diário + anúncios premiados opt-in (`Rewards`) + `Wheel` + `Membership` (sem anúncios/cosméticos) |
| **Conta e Sincronização** | **Sem autenticação tradicional** (sem login/e-mail/senha); entrada imediata como convidado (ex: `bubbly_cosmos`) com vinculação opcional via **Apple Game Center / iCloud** (iOS) e **Google Play Games Services** (Android) |
| **Métricas de Perfil** | Apenas métricas básicas (`Hands Played`, `Hands Won`, `Win Rate`, `Biggest Pot`, `Best Hand`, `Tournaments Won`, `Current Streak`) |

---

## 2. Índice da Documentação (`docs/`)

| # | Documento | Escopo Principal | Público-Alvo |
| :-: | :--- | :--- | :--- |
| **01** | [01-visao-produto-gdd.md](./01-visao-produto-gdd.md) | Visão executiva, análise do vídeo-template *Offsuit Blackjack*, personas, pilares de design, escopo MVP vs `"Coming soon!"` e regras da casa (`House Rules`). | Produto, Design, Engenharia |
| **02** | [02-regras-poker-e-engine.md](./02-regras-poker-e-engine.md) | Regras oficiais de No-Limit Texas Hold'em (`2-max` a `6-max`), `Cash Games` vs `Tournaments` (Sit & Go), máquina de estados (`stateDiagram-v2`), matemática de apostas (*Short All-In*), algoritmo de *Side Pots* / *Split Pots*, avaliador bitwise de 7 cartas e casos de borda. | Engenharia de Engine, QA |
| **03** | [03-ia-bots-e-progressao.md](./03-ia-bots-e-progressao.md) | Arquitetura da IA 100% offline, matriz numérica dos **6 níveis de dificuldade** (`Rookie` até `Master`), arquétipos comportamentais, pipeline Pré-Flop / Pós-Flop / `ICM-lite`, humanização de tempo de resposta e simulação de `100.000` mãos. | Engenharia de IA, Game Design |
| **04** | [04-design-system-e-ui.md](./04-design-system-e-ui.md) | Filosofia visual, tokens semânticos e paletas HEX dos **8 temas canônicos** (`Abyss` padrão, `Black`, `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`), tipografia com `tabular-nums`, anatomia de `Faces`, `Backs`, `Chips`, badges dos oponentes, motion (`prefers-reduced-motion`), `expo-haptics` e sound design. | Design, Frontend Mobile |
| **05** | [05-fluxos-telas-e-wireframes.md](./05-fluxos-telas-e-wireframes.md) | Mapa de navegação completo (`flowchart TD`), fluxo de partida, wireframes ASCII detalhados em **Retrato** e **Paisagem** de todas as telas (`Splash`, Mesa, Carrossel/Slider de Presets, `Journey`, Menu Hub `2×4`, Customização, `Profile`, `Settings`). | Design, UX, Frontend Mobile |
| **06** | [06-economia-retencao-e-monetizacao.md](./06-economia-retencao-e-monetizacao.md) | Economia *Play Money*, justificativa de remoção de `Shop` e `Reels`, *Sources & Sinks*, política de *Low Balance / Bankruptcy*, tabela das 6 salas e critérios de desbloqueio, curva de *Season* (`Level 0` a `50+`), catálogo de Missões Diárias/Semanais e Conquistas, `Wheel`, `Rewards` e `Membership`. | Produto, Economia, Monetização |
| **07** | [07-arquitetura-tecnica-e-dados.md](./07-arquitetura-tecnica-e-dados.md) | Stack React Native + Expo + TypeScript, arquitetura em 5 camadas (`flowchart TD`), árvore de diretórios `src/`, schema SQLite completo + chaves MMKV, contratos JSON/TS, fluxo de sync sem auth (`sequenceDiagram`), performance 60/120fps e pirâmide de testes. | Arquitetura, Engenharia Mobile |
| **08** | [08-roadmap-e-plano-mvp.md](./08-roadmap-e-plano-mvp.md) | Cronograma em fases (`Fase 0` a `Fase 3`), entregas detalhadas do MVP, critérios objetivos de *Definition of Done*, matriz de riscos e checklist de conformidade para App Store e Google Play. | Gestão, Engenharia, QA |

---

## 3. Resumo Canônico de Salas, Temas e Navegação

### As 6 Salas Progressivas (`Journey`)

| Tier | Nome na UI (`EN-US`) | Blinds | Min Buy-in | Dificuldade da IA |
| :-: | :--- | :---: | :---: | :---: |
| **1** | `Kitchen Table` | `5 / 10` | `200` | `Rookie` |
| **2** | `Neighborhood Game` | `25 / 50` | `1,000` | `Casual` |
| **3** | `Downtown Cardroom` | `100 / 200` | `5,000` | `Regular` |
| **4** | `Velvet Lounge` | `500 / 1,000` | `25,000` | `Shark` |
| **5** | `High Roller Suite` | `2,500 / 5,000` | `150,000` | `Pro` |
| **6** | `Monte Carlo Private` | `25,000 / 50,000` | `1,500,000` | `Master` |

### Estrutura de Navegação Principal

- **HUD Superior (3 elementos):** Anel de `Season Level/XP` à esquerda (abre `Journey`) · Saldo de fichas ao centro · Botão `Menu 2×2` à direita (abre o Menu Hub).
- **Menu Hub (grade simétrica `2×4`, sem `Shop` e sem `Reels`):** `Rewards` · `Wheel` · `Faces` · `Backs` · `Themes` · `Chips` · `Membership` · `Settings`.
- **Journey:** Progresso da `Season` mensal · Aba/Seção `Missions & Achievements` · Lista das 6 salas · Seção `More games` com badges `"Coming soon!"`.

---

## 4. Guia Rápido de Leitura por Papel

- **Vai implementar a Engine e a IA?** Comece por [02-regras-poker-e-engine.md](./02-regras-poker-e-engine.md) e [03-ia-bots-e-progressao.md](./03-ia-bots-e-progressao.md), depois siga para [07-arquitetura-tecnica-e-dados.md](./07-arquitetura-tecnica-e-dados.md).
- **Vai construir a UI e as animações?** Comece por [04-design-system-e-ui.md](./04-design-system-e-ui.md) e [05-fluxos-telas-e-wireframes.md](./05-fluxos-telas-e-wireframes.md).
- **Vai configurar economia, progressão e entregas?** Comece por [01-visao-produto-gdd.md](./01-visao-produto-gdd.md), [06-economia-retencao-e-monetizacao.md](./06-economia-retencao-e-monetizacao.md) e [08-roadmap-e-plano-mvp.md](./08-roadmap-e-plano-mvp.md).
