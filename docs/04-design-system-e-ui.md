# 04 — Design System & UI (`Suited Poker`)

> **Documento de Arquitetura Visual e Experiência de Interface**  
> **Produto:** `Suited Poker` (iOS & Android via React Native + Expo + TypeScript)  
> **Referência Estética:** *Offsuit Blackjack* (ultra-minimalismo *dark mode*, tátil, foco absoluto em cartas e fichas)  
> **Idioma da UI:** Inglês (`EN-US`) | **Idioma da Documentação:** Português do Brasil (`PT-BR`)

---

## 1. Filosofia Visual e Princípios de Design

O **Suited Poker** rejeita deliberadamente os clichês visuais dos jogos de poker tradicionais — feltro verde texturizado, gradientes dourados de cassino, botões 3D brilhantes, avatares caricatos e poluição de notificações/lojas. A interface segue cinco princípios estruturais:

1. **Superfície Silenciosa (*Quiet Surface*)**: O fundo da mesa é um plano escuro fosco e contínuo (padrão `Abyss`). Sem brilho especular, sem vinheta pesada e sem texturas ruidosas. O contraste existe apenas onde há informação acionável ou cartas em jogo.
2. **Hierarquia Tátil (*Cards & Chips First*)**: As cartas do jogador (`Hero`) e as cartas comunitárias ocupam o maior peso visual e luminância da tela (`#F5F7FA` sobre fundo escuro). Tudo ao redor recua para camadas de baixa saturação.
3. **Ergonomia de Polegar Único (*One-Handed Portrait-First*)**: Em orientação **Retrato (Portrait)** — modo primário do app — toda a zona de decisão (`Fold`, `Check`/`Call`, `Raise` e carrossel de apostas) fica ancorada nos 28% inferiores da tela, perfeitamente alcançável com o polegar de uma só mão. Em **Paisagem (Landscape)**, a zona de decisão migra para a lateral direita.
4. **Zero Ruído Social ou Comercial**: Não há chat na mesa (nem texto, nem emojis), não há `Shop`, não há `Reels`, nem ofertas agressivas de fichas. Tudo é **100% Free-to-Play (Play Money)**.
5. **Feedback Físico Contido (*Restrained Tactility*)**: Cada interação relevante (distribuir cartas, deslizar fichas, confirmar `Raise`, girar a `Wheel`) combina animação baseada em física de mola (*spring*) com resposta háptica sutil (`expo-haptics`) e áudio ASMR seco/tátil.

---

## 2. Design Tokens — Os 8 Temas Canônicos

A arquitetura de temas é baseada em tokens semânticos injetados via `ThemeProvider` (React Context + `useTheme()`). Todos os componentes consomem apenas tokens semânticos — nunca valores HEX literais (exceto as faces brancas das cartas e cores fixas de fichas/naipes).

### 2.1 Contrato Semântico de Tokens (`ThemeTokens`)

| Token | Papel na Interface | Regra de Contraste / Uso |
| :--- | :--- | :--- |
| `bgPrimary` | Fundo principal da mesa e telas base | Contraste mínimo `12:1` contra `textPrimary` |
| `bgSurface` | Cartões, tiles do `Menu Hub`, cards das salas e modais | Elevação sutil (`+4%` a `+7%` de luminância sobre `bgPrimary`) |
| `bgElevated` | Botões secundários, pills de ação, tooltips, slider track | Separação clara para elementos interativos |
| `borderSubtle` | Bordas de `1px` / `hairline` em cards, avatares e tiles | Opacidade baixa para definir forma sem peso visual |
| `textPrimary` | Saldos, stacks, nomes de salas, títulos e valores numéricos | Branco frio de alta legibilidade (evita `#FFFFFF` puro ofuscante) |
| `textSecondary` | Blinds, labels auxiliares, subtítulos e timestamps | Cinza/ardósia suave com contraste mínimo `4.5:1` (WCAG AA) |
| `accentPrimary` | Destaque de seleção, anel de XP/nível, botão `Deal In`, foco ativo | Cor de identidade do tema; nunca saturada em excesso |
| `accentSuccess` | Vitória no showdown (`Won`), `Check`/`Call` favorável, badge `Unlocked` | Verde esmeralda/menta equilibrado para dark mode |
| `accentDanger` | `Fold`, `All-In` de alerta, timer crítico (< 5s), badge vermelho do Hub | Vermelho coral fosco (`#E5484D` / variantes) |
| `accentWarning` | `Raise` / aposta agressiva, bônus `Rewarded Ad`, nível de blind subindo | Âmbar quente legível |

### 2.2 Paletas Completas dos 8 Temas

Os 8 temas canônicos são exatamente: **`Black`**, **`Abyss`** (padrão), **`Horizon`**, **`Twilight`**, **`Ember`**, **`Smolder`**, **`Haze`** e **`Smoke`**.

| Token | `Abyss` *(Padrão)* | `Black` *(OLED)* | `Horizon` *(Crepúsculo)* | `Twilight` *(Índigo)* |
| :--- | :--- | :--- | :--- | :--- |
| `bgPrimary` | `#0E131B` | `#000000` | `#0B1726` | `#12101E` |
| `bgSurface` | `#151C28` | `#0D0F12` | `#122236` | `#1B182C` |
| `bgElevated` | `#1E2736` | `#181B20` | `#1A2E47` | `#26213D` |
| `borderSubtle` | `#263245` | `#22262E` | `#243B59` | `#332D4F` |
| `textPrimary` | `#F1F5F9` | `#F4F6F8` | `#EEF4FA` | `#F3F1FA` |
| `textSecondary` | `#8A99AD` | `#848B96` | `#88A0BA` | `#968EB3` |
| `accentPrimary` | `#5B8DEF` | `#E2E8F0` | `#38BDF8` | `#9D7CF4` |
| `accentSuccess` | `#34D399` | `#30D158` | `#2DD4BF` | `#34D399` |
| `accentDanger` | `#EF5350` | `#FF453A` | `#F87171` | `#F45B69` |
| `accentWarning` | `#F59E0B` | `#FF9F0A` | `#FBBF24` | `#F59E0B` |

| Token | `Ember` *(Terracota)* | `Smolder` *(Musgo)* | `Haze` *(Neblina)* | `Smoke` *(Grafite)* |
| :--- | :--- | :--- | :--- | :--- |
| `bgPrimary` | `#16100E` | `#0D1512` | `#161B22` | `#141416` |
| `bgSurface` | `#211815` | `#14201B` | `#1F2630` | `#1D1D20` |
| `bgElevated` | `#2D201B` | `#1C2C25` | `#2A3340` | `#27272B` |
| `borderSubtle` | `#3D2B24` | `#263B32` | `#374252` | `#34343A` |
| `textPrimary` | `#F7F1EE` | `#EEF5F2` | `#F0F4F8` | `#F2F2F4` |
| `textSecondary` | `#A89189` | `#88A397` | `#94A2B3` | `#93939B` |
| `accentPrimary` | `#E07A5F` | `#4ADE80` | `#7DA0CA` | `#D4D4D8` |
| `accentSuccess` | `#4ADE80` | `#34D399` | `#4ADE80` | `#34D399` |
| `accentDanger` | `#E5484D` | `#EF5350` | `#EF5350` | `#EF4444` |
| `accentWarning` | `#F4A261` | `#EAB308` | `#F59E0B` | `#F59E0B` |

### 2.3 Exemplo Tipado em TypeScript (`themeTokens.ts`)

```ts
export type ThemeId =
  | 'black'
  | 'abyss'
  | 'horizon'
  | 'twilight'
  | 'ember'
  | 'smolder'
  | 'haze'
  | 'smoke';

export interface ThemeTokens {
  id: ThemeId;
  label: string;
  bgPrimary: string;
  bgSurface: string;
  bgElevated: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  accentPrimary: string;
  accentSuccess: string;
  accentDanger: string;
  accentWarning: string;
}
```

---

## 3. Tipografia e Escala Tipográfica

### 3.1 Famílias de Fonte

- **UI & Títulos (`fontSans`)**:
  - **iOS**: `SF Pro Display` / `SF Pro Text` (fonte nativa do sistema para integração absoluta com o iOS).
  - **Android**: `Plus Jakarta Sans` (ou `Inter` como fallback) empacotada via `expo-font` para manter geometria limpa e largura equilibrada em dispositivos Android.
- **Valores Numéricos e Cartas (`fontMonoTabular`)**:
  - Stacks, potes, valores de aposta, blinds, cronômetros de Season/Torneio e índices de cartas usam `fontVariant: ['tabular-nums']` obrigatório.
  - Para índices de cartas (`cardRank`), utiliza-se peso `700` (*Bold*) com tracking levemente comprimido (`-0.5px`) para que o número `10` caiba perfeitamente no canto da carta sem quebrar o ritmo visual.

### 3.2 Escala Tipográfica Completa

| Token | Tamanho (`sp`/`pt`) | Line Height | Peso | Letter Spacing | Tabular Nums | Uso Principal |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `display` | `32` | `38` | `700` (Bold) | `-0.8` | Sim | Saldo principal no HUD / Vitória de Torneio / `Suited Poker` Splash |
| `h1` | `24` | `30` | `700` (Bold) | `-0.5` | Opcional | Títulos de tela (`Journey`, `Settings`, `Profile`), Pot central |
| `h2` | `18` | `24` | `600` (SemiBold) | `-0.3` | Opcional | Nome das salas (`Kitchen Table`), cabeçalhos de modais |
| `body` | `15` | `21` | `500` (Medium) | `-0.1` | Opcional | Descrições, botões de ação (`Fold`, `Call 50`), lista de configurações |
| `caption` | `12` | `16` | `500` (Medium) | `0.2` | Sim | Blinds (`5/10`), nomes de oponentes, pills (`Check`, `All-In`), badges |
| `cardRank` | `22` *(Hero/Board)* / `11` *(Bot mini)* | `24` / `12` | `700` (Bold) | `-0.6` | Sim | Índice da carta (`A`, `K`, `Q`, `J`, `10`..`2`) |
| `chipValue` | `13` | `16` | `700` (Bold) | `0.1` | Sim | Denominação impressa na ficha e presets (`1/2 Pot`, `Pot`, `2x`) |

> **Formatação Numérica na UI**: Valores acima de `10,000` nos stacks da mesa podem usar abreviação compacta opcional ou separador de milhar (`25,000` / `1.5M`) dependendo da largura do badge, sempre mantendo precisão exata no slider de aposta e no pote central.

---

## 4. Espaçamento, Grid e Raios de Borda

### 4.1 Sistema de Espaçamento (`4pt / 8pt Grid`)

Todos os espaçamentos internos (*padding*) e externos (*margin/gap*) derivam estritamente de múltiplos de `4px`:

| Token | Valor | Uso Típico |
| :--- | :--- | :--- |
| `space.xs` | `4px` | Gap entre índice e naipe na carta; gap entre mini-cartas do bot |
| `space.sm` | `8px` | Gap entre chips de preset; padding vertical de pills de ação |
| `space.md` | `12px` | Gap entre tiles do `Menu Hub` (`2×4`); gap entre cartas comunitárias |
| `space.lg` | `16px` | Margem lateral padrão das telas (*screen horizontal gutter*) |
| `space.xl` | `24px` | Padding interno de modais/sheets e separação entre seções do `Journey` |
| `space.2xl` | `32px` | Respiro superior/inferior em telas vazias e `Splash Screen` |

### 4.2 Grid e Zonas Seguras (*Safe Areas*)

- **Retrato (Portrait)**: Largura base de referência `390pt` (iPhone 14/15/16) adaptada fluidamente de `360dp` a `430pt+`.
  - **Zona 1 — Top HUD (`56px` + `safeAreaTop`)**: Anel de nível à esquerda, saldo ao centro, botão `2×2` à direita.
  - **Zona 2 — Arena de Oponentes (`~22%` da altura)**: Arco superior simétrico com 1 a 5 badges de oponentes (conforme escolha `2-max` a `6-max`).
  - **Zona 3 — Feltro Central (`~26%` da altura)**: Pote total (`Pot: 450`), fichas animadas no centro e fileira das 5 cartas comunitárias (*Flop*, *Turn*, *River*).
  - **Zona 4 — Zona do Hero (`~20%` da altura)**: 2 cartas grandes do jogador, indicador `D`/`SB`/`BB`, stack pessoal e banner sutil da mão atual (ex: `"Two Pair"`).
  - **Zona 5 — Controles de Ação (`~22%` + `safeAreaBottom`)**: Carrossel/slider horizontal de aposta acima dos 3 botões circulares/pílula (`Fold`, `Check`/`Call`, `Raise`).
- **Paisagem (Landscape)**: Grid de **2 colunas** assimétrico:
  - **Coluna Esquerda (`68%` da largura)**: Mesa oval horizontalizada com oponentes distribuídos ao redor da borda superior/lateral, cartas comunitárias no centro e cartas do `Hero` na base esquerda/central.
  - **Coluna Direita (`32%` da largura, mín. `240px`)**: HUD condensado no topo do painel + presets/slider vertical ou compacto + os 3 botões de ação posicionados para o polegar direito.

### 4.3 Raios de Borda (*Border Radii*)

| Token | Valor | Aplicação |
| :--- | :--- | :--- |
| `cardRadius` | `16px` | Cartas do `Hero` e cartas comunitárias (`8px` para mini-cartas de oponentes) |
| `modalRadius` | `24px` | Bottom sheets (`Table Setup`, `Menu Hub`, `Profile`, `Bankruptcy Reload`) |
| `tileRadius` | `16px` | Tiles do `Menu Hub (2×4)`, cards das 6 salas e cards de customização |
| `buttonRadius` | `9999px` | Botões principais (`Fold`, `Check/Call`, `Raise`, `Deal In`), pills de ação e badges |

---

## 5. Anatomia dos Componentes Core

### 5.1 Cartas (`Faces` & `Backs`)

A carta é o elemento mais icônico do **Suited Poker**, replicando a clareza gráfica do *Offsuit Blackjack*:

- **Proporção Canônica**: `5:7` (ex: `72×101px` nas cartas comunitárias; `88×123px` nas cartas do `Hero`; `28×39px` nas mini-cartas dos bots).
- **Superfície Frontal (Padrão `Classic Minimal`)**:
  - Fundo branco fosco `#F5F7FA` com borda sutil `#DCE3EC` (`1px`) e sombra suave (`rgba(0,0,0,0.35)`, `offsetY: 4`, `radius: 10`).
  - **Canto Superior Esquerdo**: Rank grande (`cardRank`) + naipe logo abaixo em layout vertical limpo.
  - **Centro**: Naipe único centralizado de alta escala (sem ilustrações medievais de Rei/Dama/Valete na face padrão — apenas tipografia e geometria pura, mantendo leitura instantânea em movimento).
  - **Cores dos Naipes**:
    - Espadas (`♠`) e Paus (`♣`): Preto carvão `#181C24`.
    - Copas (`♥`) e Ouros (`♦`): Vermelho coral `#E53935`.
  - **Modo `4-Color Deck` (Opcional em `Settings`)**: Paus (`♣`) em verde `#2E8B57` e Ouros (`♦`) em azul `#2563EB` para acessibilidade e leitura rápida.
- **Inclinação Orgânica (*Organic Deal Tilt*)**:
  - Ao serem distribuídas, cada carta do `Hero` recebe uma leve inclinação fixa complementar (Carta 1: `-3deg`, Carta 2: `+3deg`), criando o efeito tátil de cartas reais sobre a mesa, exatamente como no vídeo-template.
  - Cartas comunitárias têm micro-variação imperceptível (`-1deg` a `+1deg`) ou alinhamento reto com `6px` de espaçamento.
  - Cartas fora da mão vencedora no Showdown reduzem opacidade para `0.45` para destacar as 5 cartas que formam a mão vencedora.
- **Verso Padrão (`Classic Stripe Back`)**:
  - Borda branca externa de `3px` (`#F5F7FA`) envolvendo um retângulo interno com fundo `accentPrimary` escurecido e listras diagonais minimalistas a `45deg` em dois tons próximos.
- **Customizações Desbloqueáveis**:
  - **`Faces`** (4 estilos): `Classic Minimal` (padrão), `Bold Index` (índices extra-grandes sem naipe central), `Dark Slate` (face grafite `#1E2430` com naipes luminosos), `Monochrome` (preto e branco puro de alto contraste).
  - **`Backs`** (6 estilos): `Diagonal Stripes` (padrão do vídeo), `Geometric Grid`, `Royal Crown`, `Dot Matrix`, `Horizon Gradient`, `Carbon Fiber`.

```text
+---------------+      +---------------+
| A             |      | ///////////// |
| ♠             |      | ///////////// |
|               |      | ///////////// |
|       ♠       |      | ///////////// |
|               |      | ///////////// |
|               |      | ///////////// |
+---------------+      +---------------+
  Face (Classic)         Back (Stripes)
```

### 5.2 Badges / Anéis Minimalistas dos Oponentes (Bots)

Cada assento ocupado por bot exibe um módulo compacto e legível sem fotos de estoque ou avatares 3D pesados:

```text
       [  D  ]              <-- Dealer Button (ou SB / BB pill sobreposta)
    ╭───────────╮
   ╱   ╭─────╮   ╲          <-- Anel SVG de progresso do turno (turn timer)
  │    │  S  │    │   ┌──┐┌──┐
  │    ╰─────╯    │   │//││//│  <-- 2 Mini-cartas (costas ou reveladas)
   ╲             ╱    └──┘└──┘
    ╰───────────╯
     Shark_Bot              <-- Nome do bot (caption, 12px)
       12,450               <-- Stack (tabular-nums)
   [ Raise 300 ]            <-- Pill da última ação (desaparece na mão seguinte)
```

- **Avatar Geométrico / Iniciais**: Círculo de `44px` (`bgSurface`) com iniciais do bot ou ícone geométrico sutil em `textPrimary`.
- **Anel de Timer de Turno**: Borda circular SVG (`strokeWidth: 2.5px`) que preenche/esvazia suavemente em sentido anti-horário quando o jogador tem a vez (`accentPrimary` → `accentWarning` aos 50% → `accentDanger` nos últimos 3s).
- **Indicadores de Posição**:
  - `D` (Dealer): Círculo branco/claro (`#F5F7FA`, texto `#181C24`, `18px`) ancorado na borda do badge.
  - `SB` / `BB`: Micro-pill discreta (`bgElevated`) exibida apenas durante o *Preflop* ou ao lado do stack até o momento da ação.
- **Estado `Folded`**: O badge inteiro cai para opacidade `0.38`, as mini-cartas deslizam sutilmente em direção ao centro e somem em fade, e a pill exibe `Fold` por 1.5s antes de limpar.
- **Estado `All-In`**: Borda do avatar recebe destaque fixo em `accentWarning` e a pill permanece travada em `All-In` até o final da mão.

### 5.3 Fichas (`Chips`)

Inspiradas diretamente nas fichas coloridas minimalistas do vídeo-template, as fichas são discos vetoriais planos com anel tracejado interno sutil e valor tipográfico centralizado em `chipValue`:

- **Cores Canônicas por Denominação Base (escalam proporcionalmente conforme os blinds da sala)**:
  1. `1× Base` (ex: `5` na `Kitchen Table`): Verde Esmeralda `#2ECC71`
  2. `2× Base` (ex: `10`): Azul Cobalto `#3B82F6`
  3. `5× Base` (ex: `25`): Roxo Índigo `#8B5CF6`
  4. `10× Base` (ex: `50`): Magenta `#EC4899`
  5. `20× Base` (ex: `100`): Laranja Coral `#F97316`
  6. `100× Base` (ex: `500`+): Dourado Fosco `#EAB308` / Carvão `#27272A` para valores milionários (`Monte Carlo Private`).
- **Estilos Desbloqueáveis em `Chips`** (4 conjuntos):
  - `Minimal Flat` (padrão do vídeo — disco limpo com anel tracejado fino)
  - `Ceramic Ring` (borda dupla contrastada)
  - `Obsidian Matte` (núcleo escuro `#14171F` com anel colorido)
  - `Royal Crown` (micro-emblema de coroa em relevo sutil)

### 5.4 Controles de Ação do Jogador (`Action Bar`)

A barra inferior foi desenhada para que qualquer decisão de *No-Limit Hold'em* aconteça em no máximo dois movimentos do polegar:

1. **Carrossel / Slider Rápido de Aposta (visível quando `Raise` / `Bet` está disponível)**:
   - Linha superior compacta com **presets horizontais clicáveis** (*pills*):
     - `Min` (aposta/raise mínimo legal)
     - `1/2 Pot`
     - `Pot`
     - `All-In`
   - Logo abaixo ou integrado ao mesmo trilho: **Slider tátil horizontal** com feedback contínuo de valor (`Raise to 350`) e passos inteligentes arredondados ao tamanho do Big Blind. Ao tocar em um preset, o slider desliza até a posição correspondente com micro-vibração (`Light`).
2. **3 Botões Principais (Circulares / Pílula Larga)**:
   - **Esquerda — `Fold`**: Pill/círculo secundário (`bgElevated`, borda `borderSubtle`, texto `accentDanger`). Oculto ou desabilitado se `Check` for grátis (opcionalmente pode exibir `Check` direto ou manter `Fold` desativado com opacidade `0.3` para preservar memória muscular). **Decisão de UX**: Manter as **3 posições fixas** para memória muscular; quando `Check` é grátis, `Fold` fica desabilitado (`opacity: 0.25`) ou pede confirmação se forçado.
   - **Centro — `Check` ou `Call <Amount>`**: Botão principal central (`bgSurface` / `accentSuccess` suave quando `Check`, ou destaque sólido limpo quando `Call 100`).
   - **Direita — `Raise <Amount>` / `Bet <Amount>` / `All-In`**: Botão destacado em `accentPrimary` (ou `accentWarning` quando o valor selecionado atinge 100% do stack e muda dinamicamente o label para `All-In`).
3. **Pré-seleção Fora do Turno (*Pre-Action Toggles*)**:
   - Enquanto os bots pensam, os 3 slots exibem toggles limpos de pré-ação (`Check / Fold`, `Check`, `Call Any`) para acelerar o ritmo da partida offline.

### 5.5 HUD Superior (`Top HUD`)

Barra fixa de `56px` no topo da tela (abaixo da *Safe Area*), composta estritamente por **3 elementos**:

1. **Esquerda — Anel de Nível / XP (`Journey` Trigger)**:
   - Círculo de `40px` com o número do nível atual no centro (ex: `12`) e arco de progresso SVG em `accentPrimary` indicando o XP da *Season* atual. Tocar abre a tela `Journey`.
2. **Centro — Saldo Total de Fichas (`Bankroll Pill`)**:
   - Pill discreta exibindo ícone minimalista de pilha de fichas + valor total formatado em `tabular-nums` (ex: `24,500`).
   - Ao ganhar ou perder fichas ao fim da mão, o número executa uma contagem rolante (*rolling counter*) suave de `450ms`. Tocar no saldo quando estiver fora de uma mão ou zerado abre o resumo rápido / *Reload*.
3. **Direita — Botão Menu `2×2` Pontilhado (`Menu Hub` Trigger)**:
   - Botão circular de `40px` (`bgSurface`) contendo uma grade minimalista de 4 pontos/quadrados (`2×2`) exatamente como no *Offsuit Blackjack*.
   - Exibe um **badge vermelho circular (`8px`, `accentDanger`)** no canto superior direito sempre que houver recompensa não coletada em `Rewards`, giro grátis disponível na `Wheel` ou missão concluída em `Journey`.

---

## 6. Motion & Microinterações

Todas as animações rodam na **UI Thread** via `react-native-reanimated` (apenas propriedades compostas: `transform` e `opacity`, garantindo `60/120fps` estáveis tanto no iOS quanto no Android).

### 6.1 Curvas e Durações Canônicas

| Interação | Curva / Física | Duração / Parâmetros | Detalhe Coreográfico |
| :--- | :--- | :--- | :--- |
| **Deal de Cartas (`Deal`)** | `withSpring` | `damping: 18, stiffness: 220, mass: 0.9` | Cartas saem do topo-centro (posição do dealer) até cada assento com `stagger` de `65ms` por carta, escalando de `0.45` para `1.0` e assumindo inclinação final (`-3deg`/`+3deg` no Hero). |
| **Flip no Showdown / Board** | `withTiming` (`Easing.bezier(0.22, 1, 0.36, 1)`) | `240ms` (`120ms` ida + `120ms` volta) | `rotateY` de `0deg` → `90deg` (troca verso por face) → `0deg` com leve `scale(1.06)` no pico do giro. |
| **Movimento de Fichas ao Pote** | `withSpring` | `damping: 20, stiffness: 240` | Pilha de fichas desliza da posição do jogador ao pote central com leve `scale(0.85)` ao pousar. |
| **Entrega do Pote ao Vencedor** | `withTiming` (`Easing.out(Easing.cubic)`) | `420ms` | Fichas agrupam-se e deslizam do centro para o badge do vencedor (ou dividem-se em caso de *Split Pot*), seguido de contagem rolante do stack. |
| **Abertura do `Menu Hub` / Modais** | `withSpring` | `damping: 22, stiffness: 260` | Bottom sheet sobe com leve *backdrop dim* (`rgba(0,0,0,0.65)` em `180ms`) e os 8 tiles entram com micro-fade coordenado. |
| **Press Feedback em Botões** | `withTiming` | `90ms` down / `140ms` up | `scale(0.95)` no toque sem ripple espalhafatoso no iOS/Android. |
| **Giro da `Wheel`** | `withDecay` / `withTiming` (`Easing.bezier(0.12, 0.85, 0.2, 1)`) | `3,200ms` | Desaceleração realista com micro-impulsos hápticos a cada pino que passa pelo ponteiro. |

### 6.2 Acessibilidade: `prefers-reduced-motion` (Obrigatório)

O app escuta `AccessibilityInfo.isReduceMotionEnabled()` na inicialização e em tempo real. Quando ativo:
- Todos os deslocamentos espaciais (`translateX`, `translateY`), rotações 3D (`rotateY` de flip) e giros contínuos da `Wheel` são **desativados**.
- Substituídos exclusivamente por **cross-fades curtos de `120ms`** (`opacity: 0 → 1`) e transição instantânea de estado nos sliders e contadores numéricos.
- Inclinações estáticas sutis (`-3deg`/`+3deg`) das cartas do `Hero` podem permanecer por não serem movimento, garantindo clareza visual.

---

## 7. Haptics & Sound Design

O áudio e a vibração do **Suited Poker** seguem a filosofia *tactile ASMR*: sons secos, orgânicos e de curta duração (`< 250ms`), sem trilha sonora de cassino ou fanfarras agressivas. Ambos possuem chaves independentes em `Settings` (`Haptics` e `Sound Effects`).

| Evento no Jogo | Padrão `expo-haptics` | Timbre Sonoro Minimalista | Regra de Disparo |
| :--- | :--- | :--- | :--- |
| **`Card Deal`** | `ImpactFeedbackStyle.Light` | Deslize rápido de papel fosco sobre superfície lisa (`~80ms`, pitch varia `±5%` por carta) | Apenas nas cartas do `Hero` e cartas comunitárias (evita excesso nos bots) |
| **`Chip Slide` / `Bet`** | `ImpactFeedbackStyle.Light` | Clique cerâmico seco de 2–3 fichas empilhadas (`~110ms`) | Ao confirmar `Call` ou mover o slider pelos presets |
| **`Check Tap`** | `ImpactFeedbackStyle.Soft` *(iOS)* / `Light` | Duplo toque abafado de madeira/dedo na mesa (`~90ms`) | Ao jogador ou bot dar `Check` |
| **`Fold`** | `ImpactFeedbackStyle.Light` | Sopro seco de carta sendo descartada (`~100ms`, filtro passa-baixa) | Apenas na ação do `Hero` |
| **`Raise Confirm`** | `ImpactFeedbackStyle.Medium` | Clique duplo de fichas com leve ressonância grave (`~140ms`) | Ao confirmar `Bet` ou `Raise` |
| **`All-In`** | `ImpactFeedbackStyle.Heavy` | Empurrão firme de pilha completa de fichas (`~220ms`) | Quando o `Hero` vai `All-In` |
| **`Win Pot`** | `NotificationFeedbackType.Success` | Acorde minimalista de 2 notas em marimba/vidro suave + cascata curta de fichas (`~320ms`) | Quando o `Hero` vence a mão ou o `Tournament` |
| **`Turn Alert`** *(Timer < 4s)* | `NotificationFeedbackType.Warning` | Pulso grave discreto (1 beat a cada segundo restante) | Apenas se o jogador demorar nos últimos 3s |
| **`Level Up` / `Reward Claim`** | `NotificationFeedbackType.Success` | Chime cristalino limpo e curto (`~280ms`) | Ao subir de nível na `Season` ou resgatar `Rewards` |
| **`Wheel Spin`** | `SelectionFeedback` por pino | Tick mecânico de madeira/metal sincronizado ao ângulo da roleta | Durante a rotação da `Wheel` até parar no prêmio |

---

## 8. Regras de Implementação para Engenharia (Checklist de UI)

- [ ] Nenhum valor de cor literal fora de `themeTokens.ts`, `cardPalette.ts` e `chipPalette.ts`.
- [ ] Todos os textos numéricos dinâmicos (`stack`, `pot`, `blinds`, `timer`) usam `fontVariant: ['tabular-nums']` para evitar tremor horizontal durante animações.
- [ ] Todos os botões de ação na mesa possuem área mínima de toque de `48×48dp` (mesmo quando visualmente compactos).
- [ ] Suporte completo a `SafeAreaView` / `useSafeAreaInsets` para *Dynamic Island* (iOS) e barras de navegação por gesto (Android).
- [ ] Testes visuais obrigatórios nos 8 temas (`Black`, `Abyss`, `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze`, `Smoke`) em Portrait (`390×844`) e Landscape (`844×390`).
