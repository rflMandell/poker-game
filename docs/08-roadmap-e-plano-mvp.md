# 08 — Roadmap de Desenvolvimento e Plano de Entrega (MVP ao Pós-MVP)

**Produto:** Suited Poker  
**Plataforma:** iOS & Android (React Native + Expo, TypeScript Strict)  
**Orientação:** Retrato (*Portrait*, uso com uma mão) como padrão + suporte responsivo a Paisagem (*Landscape*)  
**Modelo:** 100% Free-to-Play (*Play Money*), 100% Offline Single-Player no MVP  

---

## 1. Visão Geral de Entregas por Fases

O plano de entrega do **Suited Poker** é dividido em quatro macrofases incrementais ao longo de **9 semanas até o lançamento da v1.1 (MVP + Retenção/Sync)**, seguidas por uma **Fase 3 (Pós-MVP)** orientada à expansão de variantes e conectividade multiplayer.

O princípio arquitetural central é **validar o núcleo matemático e determinístico do No-Limit Texas Hold'em antes de construir qualquer interface**, garantindo zero bugs de cálculo de potes ou avaliação de mãos desde a Fase 0.

```mermaid
flowchart LR
    F0["Fase 0: Fundacao e Nucleo (Semanas 1-2) - Repo Expo, Tokens, Engine TS, 100k Hands"]
    F1["Fase 1: MVP Jogavel Offline (Semanas 3-6) - Portrait/Landscape, 6 Bots, Sit & Go, AdMob"]
    M1["Marco M1: MVP Gate (Fim da Semana 6) - 60fps, 0 Side Pot Bugs, 100% Offline"]
    F2["Fase 2: Retencao e Sync (Semanas 7-9) - Season, Missions & Achievements, 8 Temas, iCloud/Play Games"]
    M2["Marco M2: Store Launch (Fim da Semana 9) - Submissao App Store e Google Play"]
    F3["Fase 3: Pos-MVP (Ciclos Futuros) - Short Deck, Omaha PLO, Spin & Go, Private Tables, Online"]

    F0 --> F1
    F1 --> M1
    M1 --> F2
    F2 --> M2
    M2 --> F3
```

### Resumo Executivo do Cronograma

| Fase | Janela | Objetivo Principal | Entregável Chave (Gate) |
| :--- | :--- | :--- | :--- |
| **Fase 0** | Semanas 1–2 | Fundação técnica e motor puro de poker em TypeScript | Engine validada via simulação determinística (100k mãos) |
| **Fase 1** | Semanas 3–6 | Experiência jogável completa offline (*Cash Games* & *Tournaments*) | Build interno instalável (TestFlight / Internal Testing) |
| **Fase 2** | Semanas 7–9 | Camada de progressão, cosméticos, sync sem login e polimento | Release Candidate aprovado nos checklists das lojas |
| **Fase 3** | Pós-v1.0 | Expansão de variantes (`Coming soon!`) e infraestrutura online | Lançamento gradual por *feature flags* e backend WebSocket |

---

## 2. Fase 0 — Fundação & Núcleo de Poker (Semanas 1–2)

A Fase 0 estabelece a base de código, os tokens visuais da estética ultra-minimalista *dark mode* e toda a lógica matemática do jogo isolada de dependências de UI ou plataforma.

### 2.1 Escopo Técnico e Tarefas

| ID | Área | Entrega Detalhada | Critério de Verificação |
| :--- | :--- | :--- | :--- |
| `F0-01` | Setup do Projeto | Inicializar repositório React Native + Expo (Managed/Prebuild workflow), `tsconfig.json` com `strict: true`, ESLint, Prettier, Vitest/Jest e estrutura modular (`src/engine`, `src/ai`, `src/theme`, `src/storage`, `src/ui`). | `tsc --noEmit` e suíte de testes rodando no CI sem warnings. |
| `F0-02` | Design Tokens & Temas | Estruturar sistema de tokens semânticos (`background`, `surface`, `felt`, `accent`, `textPrimary`, `textMuted`, `danger`, `chip`) e cadastrar os 8 temas canônicos: `Black`, `Abyss` (padrão), `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`. | Alternância dinâmica de tema em tempo de execução sem recriar árvore de navegação. |
| `F0-03` | Engine NLHE (TS Puro) | Implementar máquina de estados determinística para **No-Limit Texas Hold'em**: *Dealing*, *Pre-Flop*, *Flop*, *Turn*, *River*, *Showdown*, movimentação de *Dealer Button*, regras de *Heads-up* (2-max: SB é o botão), *Dead Button*, *Min-Raise* e ações (`Fold`, `Check`, `Call`, `Raise`, `All-In`). | Zero dependências do React Native dentro de `src/engine`; execução pura em Node.js. |
| `F0-04` | Avaliador de Mãos | Implementar avaliador rápido de 7 cartas para 5 melhores cartas (*High Card* até *Royal Flush*) usando *lookup tables* ou bitmasks determinísticos para baixa latência (usado também pelos bots). | Avaliação de > 500.000 mãos/seg em dispositivo móvel de referência e empates (*split pots*) com kickers validados. |
| `F0-05` | Algoritmo de Side Pots | Implementar divisor de potes principais e múltiplos *Side Pots* para cenários complexos (múltiplos *all-ins* simultâneos, *short all-in* abaixo do *min-raise*, retorno de fichas não pagas e *odd chips* para o primeiro jogador à esquerda do botão). | 100% de aprovação em casos extremos documentados (*multi-way all-in* de 2 a 6 jogadores). |
| `F0-06` | Testes Determinísticos | Criar PRNG seedável (*Mulberry32* ou *xorshift128+*) para embaralhamento (*Fisher-Yates*) reproduzível e rodar *fuzz tester* de **100.000 mãos** automáticas validando conservação total de fichas (`sum(stacks) + pot == constante`). | 100.000 mãos simuladas com `0` exceções, `0` travamentos de turno e conservação exata de fichas. |

### 2.2 Arquitetura de Validação da Engine (Fluxo Determinístico)

```mermaid
flowchart TD
    S["Seed Deterministica (PRNG)"] --> D["Embaralhamento Fisher-Yates"]
    D --> E["Engine NLHE (2-max a 6-max)"]
    E --> A["Bot / Acao Simulada"]
    A --> E
    E --> P["Calculo de Main Pot & Side Pots"]
    P --> H["Avaliador de Maos (7->5 Cartas)"]
    H --> V["Assercao: Conservacao Total de Fichas"]
```

---

## 3. Fase 1 — MVP Jogável Offline (Semanas 3–6)

A Fase 1 transforma o motor validado em um aplicativo completo, responsivo, tátil e 100% funcional sem conexão à internet, entregando o loop principal de **Cash Games** e **Tournaments** (Sit & Go).

### 3.1 Mesa, Controles e Ergonomia (Semanas 3–4)

- **Layout Principal em Retrato (*Portrait*) + Adaptação Paisagem (*Landscape*)**:
  - Mesa vertical otimizada para operação com o polegar (*one-handed play*), mantendo cartas comunitárias, pote central e controles inferiores na zona natural de alcance.
  - Adaptação responsiva para *Landscape* (tablets e rotação opcional), reposicionando assentos em formato elíptico horizontal mantendo legibilidade dos stacks e cartas.
- **HUD de 3 Elementos**:
  - Interface enxuta sem poluição visual: (1) Barra superior minimalista (botão de retorno/menu, nome da sala/blinds, saldo/stack), (2) Área central da mesa (assentos, cartas, fichas no pote), (3) Painel inferior de ação.
- **Controles de Ação e Carrossel Rápido de Apostas**:
  - Botões primários claros em EN-US: `Fold`, `Check` / `Call` (dinâmico conforme estado da rodada) e `Raise`.
  - Carrossel/slider tátil com presets rápidos: `Min`, `1/2 Pot`, `Pot`, `All-In`, permitindo ajuste fino sem digitação numérica.
- **Badges Minimalistas dos Oponentes**:
  - Exibição discreta apenas de avatar/ícone, nome do bot, stack atual, badge de estado (`Fold`, `Check`, `Call`, `Raise`, `All-In`, `Dealer`) e indicador de turno.
  - **Restrição estrita de produto**: sem chat na mesa (nem texto, nem emojis).
- **Feedback Sensorial e Acessibilidade**:
  - **Haptics**: micro-vibrações nativas (`expo-haptics`) diferenciadas para *deal*, *check*, *chip slide/raise*, *all-in* e vitória de pote.
  - **Áudio minimalista**: efeitos sonoros sutis e secos (baralho, toque de ficha, *check* na mesa), respeitando mute global e interruptor de áudio do sistema.
  - **`prefers-reduced-motion`**: detecção automática de acessibilidade do SO + toggle em `Settings`, substituindo deslizamentos longos por *crossfades* instantâneos.

### 3.2 Bots IA, Salas Canônicas e Modos de Jogo (Semana 5)

- **Configuração de Partida**:
  - Seleção explícita de tamanho da mesa de **2 a 6 jogadores** (`2–6 Players`: 2-max até 6-max).
  - Seleção de formato: `Cash Games` (entrada e rebuy livre dentro da mesa) e `Tournaments` (Sit & Go offline com estrutura progressiva de blinds e eliminação até o campeão).
- **As 6 Salas Canônicas (*Journey*) e Curva de IA**:

| # | Nome da Sala (UI) | Blinds | Min Buy-in | Nível da IA | Comportamento Esperado do Bot |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `Kitchen Table` | `5/10` | `200` | `Rookie` | Passivo, paga com mãos marginais, raramente aplica 3-bet ou blefa no river. |
| 2 | `Neighborhood Game` | `25/50` | `1,000` | `Casual` | Noção básica de força de mão pré-flop; apostas dimensionadas de forma previsível. |
| 3 | `Downtown Cardroom` | `100/200` | `5,000` | `Regular` | Respeita posição (*IP/OOP*), aplica *C-bet* padrão e evita *calls* ruins fora de odds. |
| 4 | `Velvet Lounge` | `500/1,000` | `25,000` | `Shark` | Agressivo seletivo, explora mesas *short-handed*, usa *semi-bluffs* com *draws*. |
| 5 | `High Roller Suite` | `2,500/5,000` | `150,000` | `Pro` | Ranges balanceados, leitura de textura de board, pressão constante em *ICM* de Sit & Go. |
| 6 | `Monte Carlo Private` | `25,000/50,000` | `1,500,000` | `Master` | Mix equilibrado de valor/blefe (*GTO-inspired* simplificado) + exploração dinâmica de frequência. |

### 3.3 Persistência, Menu Hub, Economia Play Money e Métricas (Semana 6)

- **Persistência Local Híbrida**:
  - **MMKV**: preferências rápidas, tema ativo (`Abyss` por padrão), toggles de som/haptics, `House Rules`, saldo em cache, estado do usuário convidado (username gerado automaticamente no formato `bubbly_cosmos`, sem e-mail ou senha).
  - **SQLite**: histórico de mãos resumido, estatísticas agregadas, progresso em `Tournaments` e registro de recompensas coletadas (para auditoria offline de recargas).
- **Menu Hub Simétrico 2×4 (8 Itens Canônicos)**:
  - Grade fixa 2×4 na navegação secundária: `Rewards`, `Wheel`, `Faces`, `Backs`, `Themes`, `Chips`, `Membership`, `Settings`.
  - **`Shop` e `Reels` NÃO existem no app** (removidos do escopo para preservar o foco 100% Free-to-Play e minimalista).
  - *Nota de MVP*: Na Fase 1, `Rewards`, `Themes` (com `Abyss` + ao menos 1 tema desbloqueável) e `Settings` estão 100% ativos; os demais itens do grid 2×4 já aparecem estruturados no Hub com estados iniciais ou liberação completa na Fase 2.
- **`Settings`, `House Rules` e Métricas Básicas**:
  - `Settings` inclui som, haptics, *Reduced Motion*, visualização de cartas (ex.: *4-Color Deck* opcional dentro de `House Rules` / preferências de mesa) e regras configuráveis de mesa (*House Rules*, como *Run It Twice* ou *Straddle* opcional se habilitado offline, mantendo o padrão NLHE tradicional).
  - Perfil exibe **apenas métricas básicas**: Mãos jogadas, Vitórias, Maior pote, Melhor mão, Torneios vencidos e Sequência.
- **Política de Recarga Gratuita & Monetização Ética (100% Play Money)**:
  - **Nunca há venda de fichas com dinheiro real**.
  - **Recarga Gratuita Periódica**: se o saldo cair abaixo do mínimo de `Kitchen Table` (`200`), o jogador recebe recarga gratuita baseada em cooldown ou botão imediato de *Free Refill*.
  - **Bônus Diário**: recompensa gratuita progressiva ao abrir o app diariamente.
  - **Anúncio Premiado (*Rewarded Ad*)**: integração opcional com Google AdMob (`Rewarded`) para ganhar pacote extra de fichas virtuais mediante exibição voluntária de vídeo, funcionando com *graceful fallback* quando offline.

### 3.4 Critérios de Aceite (Definition of Done) do MVP

O MVP só é considerado concluído para avançar à Fase 2 quando **todos** os critérios abaixo forem verificados objetivamente:

- [ ] **Integridade Matemática (0 Bugs de Side Pot):** 100% dos testes unitários e casos extremos de *split pot*, *side pots* múltiplos, *all-in* parcial e *heads-up blinds* passando sem falhas.
- [ ] **Estabilidade em Escala (100k Mãos):** Simulação automatizada de **100.000 mãos** contínuas (misturando mesas de 2 a 6 jogadores e todas as 6 dificuldades de IA) executada sem crashes, *memory leaks* ou violação da soma total de fichas.
- [ ] **Fluidez Visual (60fps):** Animações de distribuição de cartas, virada comunitária, deslize de fichas e carrossel de apostas (`Min`, `1/2 Pot`, `Pot`, `All-In`) rodando a **60fps estáveis** via Reanimated/Worklets (UI Thread), inclusive em aparelhos Android intermediários.
- [ ] **Funcionamento 100% Offline:** Todas as jornadas (`Cash Games`, `Tournaments`, 6 salas, bots, persistência SQLite/MMKV, `Settings`, Métricas Básicas e recarga gratuita) operam integralmente em Modo Avião, sem chamadas obrigatórias de rede.
- [ ] **Ergonomia e Orientação:** Fluxo completo jogável com uma mão em *Portrait* e layout íntegro em *Landscape*, sem sobreposição em *notch* / *Dynamic Island* e respeitando `prefers-reduced-motion`.
- [ ] **Conformidade de Escopo:** Zero chat na mesa, zero autenticação por e-mail/senha, ausência total de `Shop`/`Reels` e zero venda de fichas por dinheiro real.

---

## 4. Fase 2 — Retenção, Cosméticos, Sync & Polimento (Semanas 7–9)

A Fase 2 completa o ecossistema do **Suited Poker**, ativando os sistemas de progressão de longo prazo, personalização estética integral e sincronização nativa silenciosa entre dispositivos.

### 4.1 Sistemas de Progressão e Retenção (Semana 7)

- **Tela `Journey` Consolidada**:
  - Centraliza a entrada nas **6 Salas Canônicas** (`Kitchen Table` até `Monte Carlo Private`), o progresso da **`Season`** atual e o acesso a **`Missions & Achievements`**.
  - Exibe os cartões de expansão futura com o badge **`"Coming soon!"`**: `Omaha (PLO)`, `Short Deck`, `Spin & Go`, `Private Tables` e `Online Multiplayer`.
- **`Season` Mensal**:
  - Trilha mensal com barra de XP alimentada por mãos jogadas, potes vencidos e colocações em `Tournaments`.
  - Desbloqueio sequencial de recompensas cosméticas e bônus de fichas virtuais por nível da temporada.
- **`Missions & Achievements`**:
  - Missões Diárias (ex.: jogar X mãos, vencer com par na mão, completar 1 Sit & Go) e Missões Semanais rotativas.
  - Conquistas permanentes ligadas a marcos de carreira (ex.: primeiro *Royal Flush*, vencer em `Monte Carlo Private`, sequência de vitórias).

### 4.2 Cosméticos Completos, `Wheel` e `Membership` (Semana 8)

- **Ativação Integral do Menu Hub 2×4**:
  - `Rewards`: hub de resgate de bônus diário, recarga gratuita e recompensas de *Season*/*Missions*.
  - `Wheel`: roleta diária gratuita (com giro extra opcional via *Rewarded Ad* quando online) premiando fichas virtuais ou tokens cosméticos.
  - `Themes`: liberação completa de todos os **8 temas canônicos** (`Black`, `Abyss`, `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`).
  - `Faces` & `Backs`: coleção de estilos minimalistas de frentes de cartas (incluindo opções de alto contraste e *4-color*) e versos geométricos.
  - `Chips`: conjuntos visuais de fichas desbloqueáveis por progressão nas salas e temporadas.
  - `Membership`: clube de fidelidade/benefícios **exclusivamente compatível com Play Money** (ex.: remoção de anúncios opcionais, acesso antecipado a cosméticos sazonais ou bônus visuais de mesa), mantendo estritamente **proibida qualquer venda direta de fichas**.

### 4.3 Sincronização Cross-Device sem Auth Tradicional (Semana 9)

- **Entrada Instantânea como Convidado**:
  - Zero telas de login, cadastro, senha ou verificação de e-mail. No primeiro boot, o jogador já entra com um identificador local amigável (padrão `bubbly_cosmos`).
- **Sync Opcional via Serviços Nativos de Plataforma**:
  - **iOS**: **Apple Game Center / iCloud (CloudKit / NSUbiquitousKeyValueStore)** para backup automático de perfil, métricas básicas, cosméticos desbloqueados e saldo.
  - **Android**: **Google Play Games Services (Saved Games / Snapshots)** para sincronização equivalente.
- **Política de Resolução de Conflitos**:
  - Merge determinístico por campo: métricas acumulativas (mãos jogadas, vitórias, torneios vencidos) usam `max()` ou soma via delta versionado; cosméticos desbloqueados usam união de conjuntos (`union`); maior pote e melhor mão usam `max()`; saldo usa *timestamp* + nonce de dispositivo com diálogo claro caso haja divergência relevante entre nuvem e aparelho local.

---

## 5. Fase 3 — Pós-MVP e Expansão Futura

Após a consolidação das métricas de retenção e estabilidade da versão offline em produção, os itens marcados com **`"Coming soon!"`** na tela `Journey` serão entregues em ciclos independentes controlados por *feature flags*.

### 5.1 Sequenciamento Recomendado de Lançamento

```mermaid
flowchart LR
    P1["Ciclo 3.1: Short Deck (6+ Hold'em)"] --> P2["Ciclo 3.2: Omaha (PLO)"]
    P2 --> P3["Ciclo 3.3: Spin & Go (3-Max Hyper)"]
    P3 --> P4["Ciclo 3.4: Online Multiplayer (WebSocket)"]
    P4 --> P5["Ciclo 3.5: Private Tables (Salas com Codigo)"]
```

### 5.2 Diretrizes por Modalidade

1. **`Short Deck` (Ciclo 3.1 — Offline primeiro):**
   - Menor impacto estrutural na engine (mesma interface de 2 cartas na mão), exigindo apenas remoção das cartas `2` a `5`, ajuste de ranking (Flush > Full House) e adaptação da heurística dos bots.
2. **`Omaha (PLO)` (Ciclo 3.2 — Offline primeiro):**
   - Extensão da UI de assento para exibir 4 *hole cards*, novo cálculo de aposta máxima *Pot-Limit* no carrossel de apostas e regra estrita de usar exatamente 2 cartas da mão + 3 do board no avaliador.
3. **`Spin & Go` (Ciclo 3.3 — Offline primeiro):**
   - Sit & Go *3-max* hiper-turbo com roleta multiplicadora pré-jogo (usando a mesma infraestrutura visual de `Wheel`) e níveis de blinds acelerados.
4. **`Online Multiplayer` (Ciclo 3.4 — Infraestrutura de Servidor):**
   - Introdução de servidor autoritativo em Node.js/TypeScript reutilizando **exatamente o mesmo pacote `src/engine` da Fase 0** via WebSockets, garantindo paridade total de regras.
   - Adição de *timer* de turno (*timebank*), reconexão automática e prevenção básica de conluio/multi-accounting via IDs de Game Center / Play Games.
5. **`Private Tables` (Ciclo 3.5 — Social Controlado):**
   - Criação de mesas privadas entre amigos via código de convite ou deep link, mantendo o DNA minimalista (configuração de blinds, tamanho `2–6 Players` e `House Rules` da sala), sem abrir chat de texto tóxico.

---

## 6. Matriz de Riscos e Mitigações

| Categoria | Risco Identificado | Probabilidade | Impacto | Estratégia de Mitigação |
| :--- | :--- | :---: | :---: | :--- |
| **Técnico** | Queda de FPS nas animações de cartas e carrossel em Androids de entrada | Média | Alto | Rodar todas as animações na UI Thread com `react-native-reanimated` + `react-native-gesture-handler`; evitar sombras pesadas (`elevation` excessiva) durante movimento; respeitar `prefers-reduced-motion` como fallback leve. |
| **Técnico** | Edge cases raros em *side pots* múltiplos, *all-in* abaixo do *min-raise* ou divisão de *odd chips* | Média | Crítico | Isolar engine em TS puro na Fase 0; validar com 100k mãos em *fuzz testing* e testes unitários baseados em propriedades (conservação de fichas). |
| **Técnico** | Conflitos de sincronização offline/online entre iCloud e Play Games (perda ou duplicação de progresso) | Média | Alto | Estratégia *local-first* em SQLite/MMKV com versionamento monotônico; merge por união para cosméticos/conquistas e `max()` para estatísticas históricas; prompt de escolha em divergência de saldo. |
| **Produto** | Economia de *Play Money* inflacionada (fichas perdem valor rapidamente) ou jogador "quebrar" e abandonar o app | Alta | Alto | Separar estritamente os buy-ins das 6 salas (`200` a `1,500,000`); manter recarga gratuita limitada a piso seguro (`Kitchen Table`) para preservar a sensação de conquista ao subir para `Velvet Lounge` e `Monte Carlo Private`. |
| **Produto** | Bots de IA frustrantes (jogando de forma aleatória no `Rookie` ou lendo cartas no `Master`) | Média | Alto | **Regra absoluta de honestidade**: bots nunca têm acesso às cartas fechadas dos oponentes nem às próximas cartas do baralho; calibrar frequências por perfil (*VPIP/PFR/Aggression*) e simular atraso humano natural de 400ms–1200ms. |
| **Lojas (Compliance)** | Rejeição na App Store ou Google Play por aparência de aplicativo de apostas com dinheiro real (*Real-Money Gambling*) | Média | Crítico | Garantir 100% *Play Money* sem *cash-out*, sem prêmios reais e **sem venda de fichas**; incluir aviso explícito de entretenimento sem dinheiro real na tela inicial/`Settings` e nos metadados da loja; declarar corretamente como *Simulated Gambling*. |

---

## 7. Checklist de Publicação (App Store & Google Play)

### 7.1 Classificação Etária e Políticas de Conteúdo

- [ ] **Declaração de *Simulated Gambling*:** Preencher questionários etários da Apple App Store e Google Play IARC marcando explicitamente a presença de **Simulated Gambling** (jogos de cartas estilo cassino sem dinheiro real).
- [ ] **Conformidade Regional:** Verificar restrições automáticas de faixa etária (tipicamente `17+` na App Store e `18+` / `Teen+` dependendo da jurisdição no IARC) e bloqueios em países com legislação específica para *social casino*, se aplicável.
- [ ] **Transparência *Play Money*:** Inserir texto claro na descrição da loja e dentro de `Settings` confirmando que todas as fichas são virtuais, não possuem valor monetário e não podem ser trocadas por dinheiro ou prêmios reais.
- [ ] **Política de Anúncios (AdMob Rewarded):** Configurar filtro de conteúdo de anúncios compatível com a classificação etária do app e garantir que anúncios premiados nunca sejam obrigatórios para continuar jogando (*Free Refill* sempre disponível).

### 7.2 Privacy Manifest (iOS) e Data Safety (Google Play)

- [ ] **Apple `PrivacyInfo.xcprivacy`:** Declarar todas as APIs de razão obrigatória (*Required Reason APIs*), especificamente acesso a armazenamento local (`UserDefaults` / MMKV, timestamps de arquivo de SQLite) e SDK do Google AdMob.
- [ ] **App Tracking Transparency (ATT):** Se o AdMob utilizar IDFA para anúncios personalizados no iOS, implementar prompt ATT claro; caso opte por anúncios contextuais/não-personalizados no MVP, remover solicitação de IDFA para maximizar aprovação e privacidade.
- [ ] **Google Play *Data Safety*:** Declarar ausência de coleta de dados pessoais (nome, e-mail, senha, telefone). Informar apenas uso de identificador de dispositivo/anúncios (se AdMob ativo) e dados de progresso vinculados opcionalmente ao Google Play Games Services.
- [ ] **Links Obrigatórios:** Hospedar *Privacy Policy* e *Terms of Use* acessíveis pela página da loja e por link dentro de `Settings`.

### 7.3 QA em Dispositivos Reais e Pré-Submissão

- [ ] **Matriz de Telas e Safe Areas:** Testar em iPhone pequeno (SE / Mini), iPhone com *Dynamic Island* (Pro/Pro Max), iPad (modo *Landscape*) e aparelhos Android de entrada (2–3 GB RAM) e tela alongada (20:9).
- [ ] **Verificação de Orientação:** Validar transição suave entre *Portrait* (principal) e *Landscape* sem perda do estado da mão em andamento nem corte dos botões `Fold`, `Check/Call`, `Raise` ou do carrossel de apostas.
- [ ] **Acessibilidade:** Testar com *Reduce Motion* ativado no iOS e *Remove Animations* no Android, além de *VoiceOver*/*TalkBack* nos menus do Hub 2×4 e tela `Journey`.
- [ ] **Teste em Modo Avião Prolongado:** Jogar ao menos 1 sessão completa de `Cash Games` e 1 torneio Sit & Go (`Tournaments`) do início ao fim completamente offline, encerrando e reabrindo o app para confirmar integridade da persistência SQLite/MMKV.
- [ ] **Validação de Sync:** Testar backup e restauração via Apple Game Center / iCloud entre dois iPhones e via Google Play Games Saved Games entre dois aparelhos Android (incluindo cenário de conflito offline).
- [ ] **Assets de Loja:** Produzir capturas de tela em *Portrait* exibindo o tema padrão `Abyss`, a mesa limpa com o HUD de 3 elementos, a tela `Journey` com as salas e o Menu Hub 2×4, sem utilizar termos que sugiram dinheiro real.
