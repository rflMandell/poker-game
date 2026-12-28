# Suited Poker

<p align="center">
  <img alt="Expo" src="https://img.shields.io/badge/Expo-SDK_52-000020?style=flat-square&labelColor=1B2632&logo=expo&logoColor=white">
  <img alt="React Native" src="https://img.shields.io/badge/React_Native-0.76-61DAFB?style=flat-square&labelColor=1B2632&logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&labelColor=1B2632&logo=typescript&logoColor=white">
  <img alt="Offline-First" src="https://img.shields.io/badge/mode-100%25_Offline-2F8A5B?style=flat-square&labelColor=1B2632">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-8A6A3F?style=flat-square&labelColor=1B2632"></a>
</p>

**Um jogo mobile de No-Limit Texas Hold'em single-player, 100% offline e gratuito, projetado com estética ultra-minimalista em dark mode**: sem pop-ups invasivos, sem loja de fichas e sem dinheiro real — apenas o foco tátil nas cartas, nas apostas e na leitura de mesa.

---

## Sinopse

O **Suited Poker** nasceu com a proposta de eliminar o ruído visual e financeiro comum nos aplicativos de poker tradicionais. Inspirado na clareza ergonômica de *Offsuit Blackjack*, o app permite entrar em segundos como convidado (ex.: `bubbly_cosmos`) e jogar partidas rápidas de **Cash Game** ou **Tournament (Sit & Go)** contra oponentes de IA em mesas de **2 a 6 jogadores (`2-max` a `6-max`)**.

Projetado **Portrait-first** para uso confortável com uma única mão e com suporte responsivo ao modo **Paisagem (`Landscape`)**, o jogo combina um motor determinístico de poker em TypeScript puro com animações a 60/120fps, feedback háptico sincronizado e persistência local imediata.

---

## Informações Principais

### Modos e Regras

- **Variante:** No-Limit Texas Hold'em tradicional (avaliação de 7 cartas, *side pots*, *split pots* e *short all-in*).
- **Formatos:** `Cash Games` e `Tournaments` (Sit & Go offline com progressão de *blinds*).
- **Tamanho da mesa:** Configurável de `2-max` (Heads-Up) a `6-max` (6-handed).
- **Entrada imediata:** Sem cadastro, e-mail ou senha; perfil local gerado automaticamente ao abrir o app.
- **Idioma da interface:** `EN-US` (termos canônicos de poker e menus limpos).

### Progressão e Salas (`Journey`)

A trilha principal conta com **6 salas temáticas** com *blinds*, *buy-in* mínimo e inteligência artificial escaláveis (`Rookie` até `Master`), além de trilha mensal de **Season** (`Level 0` a `50+`), **Missions & Achievements** e guia de regras (`House Rules`).

| Tier | Sala (`Journey`) | Blinds | Buy-in Mínimo | Nível da IA |
| :-: | :--- | :---: | :---: | :---: |
| **1** | `Kitchen Table` | `5 / 10` | `200` | `Rookie` |
| **2** | `Neighborhood Game` | `25 / 50` | `1,000` | `Casual` |
| **3** | `Downtown Cardroom` | `100 / 200` | `5,000` | `Regular` |
| **4** | `Velvet Lounge` | `500 / 1,000` | `25,000` | `Shark` |
| **5** | `High Roller Suite` | `2,500 / 5,000` | `150,000` | `Pro` |
| **6** | `Monte Carlo Private` | `25,000 / 50,000` | `1,500,000` | `Master` |

### Economia, Customização e Sincronização

- **100% Play Money:** Sem compra de fichas (`Shop` e `Reels` não existem). Recargas gratuitas, bônus diário (`Rewards`), roleta (`Wheel`), missões e assinatura cosmética opcional (`Membership`).
- **Menu Hub (`2×4`):** Acesso rápido a `Rewards`, `Wheel`, `Faces`, `Backs`, `Themes`, `Chips`, `Membership` e `Settings`.
- **8 Temas Canônicos:** `Abyss` (padrão), `Black`, `Horizon`, `Twilight`, `Ember`, `Smolder`, `Haze` e `Smoke`.
- **Cloud Sync Opcional:** Sincronização intra-ecossistema sem login tradicional via **Apple Game Center / iCloud** (iOS) e **Google Play Games Services** (Android).

---

## Tecnologias Usadas

| Camada | Tecnologia | Uso no Projeto |
| :--- | :--- | :--- |
| **Framework & Runtime** | **React Native `0.76`** + **Expo `~52.0`** | Base única iOS e Android com New Architecture (`newArchEnabled: true`) e Hermes. |
| **Linguagem** | **TypeScript `^5.7`** (`strict`) | Tipagem estrita na UI, estado, armazenamento e motor de regras. |
| **Animações & Gestos** | **Reanimated `~3.16`** + **Gesture Handler `~2.20`** | Slider tátil de apostas, *card deal/flip* no UI Thread e suporte a *Reduce Motion*. |
| **Estado** | **Zustand `^5.0`** | Stores leves (`useTableStore`, `usePlayerStore`, `useSettingsStore`, `useUiStore`). |
| **Persistência Local** | **expo-sqlite `~15.1`** + **react-native-mmkv `^3.2`** | SQLite para histórico, missões, ledger e snapshots; MMKV (JSI) para preferências e tema síncrono. |
| **Áudio, Hápticos & UI** | **expo-av**, **expo-haptics**, **expo-crypto**, **react-native-svg**, **react-native-safe-area-context** | Efeitos sonoros pré-carregados, feedback tátil, PRNG/entropia, ícones vetoriais e áreas seguras. |
| **Testes & Qualidade** | **Vitest `^2.1`**, **ESLint `^9.17`**, **Prettier `^3.4`** | Testes unitários, simulação/fuzz de 100k mãos na engine, lint e formatação. |

---

## Como Testar o Projeto

### Pré-requisitos

- **Node.js** `20+` e **npm**
- **Git**
- Para **Android**: [Android Studio](https://developer.android.com/studio) (com Android SDK, Platform-Tools/`adb` e um Android Virtual Device configurado)
- Para **iOS**: **macOS** com [Xcode](https://developer.apple.com/xcode/) instalado, Command Line Tools e **CocoaPods** (`sudo gem install cocoapods` ou `brew install cocoapods`)

> **Importante:** Este projeto utiliza módulos nativos via JSI (`react-native-mmkv`) e New Architecture habilitada (`app.config.ts`). Por isso, para executar com suporte completo em emuladores ou aparelhos físicos, utilize **Development Build** (`expo prebuild` + `expo run:android` / `expo run:ios`) em vez do app padrão Expo Go.

### 1. Instalação e Verificação Rápida

Antes de subir no emulador ou celular, você pode validar a tipagem, o lint e a suíte de testes da engine/IA/stores diretamente no terminal:

```sh
npm run typecheck
npm test
npm run lint
```

---

### 2. Testar no Emulador Android

1. Abra o **Android Studio** -> **Device Manager** e inicie um emulador (ex.: Pixel com API 34+).
2. Confirme que o emulador está visível via `adb`:
   ```sh
   adb devices
   ```
3. Gere o projeto nativo Android (na primeira vez ou após alterar dependências nativas) e compile o Development Build no emulador:
   ```sh
   npx expo prebuild --platform android
   npx expo run:android
   ```
4. Nas execuções seguintes (sem novas dependências nativas), basta iniciar o servidor Metro apontando para o Android:
   ```sh
   npm run android
   ```

---

### 3. Testar no Simulador iOS (somente macOS)

1. Certifique-se de que o **Xcode** foi aberto ao menos uma vez para instalar os componentes e simuladores iOS.
2. Gere o projeto nativo iOS (instala os pods automaticamente) e compile o Development Build no simulador:
   ```sh
   npx expo prebuild --platform ios
   npx expo run:ios
   ```
   *(Para escolher um simulador específico, execute `npx expo run:ios --device "iPhone 16 Pro"`.)*
3. Nas execuções seguintes, inicie apenas o Metro:
   ```sh
   npm run ios
   ```

---

### 4. Testar em Celular Físico Android

1. No celular Android, acesse **Configurações -> Sobre o telefone** e toque 7 vezes em **Número da versão** para ativar as **Opções do desenvolvedor**.
2. Em **Opções do desenvolvedor**, ative **Depuração USB** (ou **Depuração sem fio**).
3. Conecte o celular ao computador via cabo USB, aceite o aviso de confiança do computador na tela do celular e confirme a conexão:
   ```sh
   adb devices
   ```
4. Compile e instale o Development Build diretamente no aparelho:
   ```sh
   npx expo prebuild --platform android
   npx expo run:android --device
   ```
5. Com o app já instalado no celular, basta rodar `npm start` na mesma rede Wi-Fi (ou via USB com `adb reverse tcp:8081 tcp:8081`) e escanear o QR Code ou selecionar o servidor Metro no app.

---

### 5. Testar em Celular Físico iOS (somente macOS)

1. Conecte o iPhone/iPad ao Mac via cabo USB e toque em **Confiar** no aparelho.
2. No iPhone/iPad, ative o **Modo Desenvolvedor** em **Ajustes -> Privacidade e Segurança -> Modo Desenvolvedor** (exige reinicialização na primeira ativação).
3. Gere o projeto nativo iOS caso ainda não exista:
   ```sh
   npx expo prebuild --platform ios
   ```
4. Configure a assinatura (*Signing & Capabilities*) no Xcode para o seu Apple ID:
   ```sh
   open ios/*.xcworkspace
   ```
   No Xcode, selecione o target **SuitedPoker** -> aba **Signing & Capabilities** -> marque **Automatically manage signing** e escolha seu **Team**.
5. Instale o Development Build diretamente no iPhone conectado:
   ```sh
   npx expo run:ios --device
   ```
6. Após a instalação inicial, mantenha o Mac e o iPhone na mesma rede Wi-Fi, execute `npm start` e abra o app instalado no iPhone (ou escaneie o QR Code) para carregar o bundle em tempo real.

---

## Arquitetura e Repositório

```text
App.tsx                 Ponto de entrada (StatusBar + AppRoot)
app.config.ts           Configuração Expo (iOS/Android bundle IDs, New Arch, SQLite plugin)
src/
  app/                  Inicialização, SplashOrchestrator e navegação raiz
  engine/               Motor determinístico de No-Limit Texas Hold'em, avaliador, potes e PRNG
  ai/                   IA offline (6 tiers: Rookie a Master, ranges, bet sizing, humanização)
  economy/              Salas, regras de carteira Play Money, Wheel, Season, missões e cosméticos
  storage/              Cliente SQLite (WAL + migrations), MMKV e repositórios locais
  stores/               Stores Zustand (mesa, jogador, configurações e UI)
  services/             Áudio, hápticos, RNG criptográfico, ads opt-in, membership e Cloud Sync
  screens/              Telas principais (Splash, Table, Journey, Hub 2x4 e modais)
  components/           Componentes visuais da mesa, cartas, fichas, slider e hub
  theme/                8 temas canônicos, tipografia, espaçamento e layout responsivo
  test/                 Mocks de ambiente para testes unitários no Vitest
docs/                   GDD, regras de poker, IA, design system, wireframes, arquitetura e roadmap
```

### Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm start` | Inicia o servidor Metro (`expo start`) |
| `npm run android` | Abre o projeto no Android (`expo start --android`) |
| `npm run ios` | Abre o projeto no iOS (`expo start --ios`) |
| `npm test` | Executa toda a suíte de testes no Vitest |
| `npm run test:fuzz` | Executa o teste fuzz da engine (`src/engine/__tests__/fuzz.test.ts`) |
| `npm run typecheck` | Valida tipos TypeScript (`tsc --noEmit`) |
| `npm run lint` | Executa ESLint em todo o repositório |
| `npm run format:check` | Verifica formatação com Prettier |

## Documentação e Links

- [Índice da Documentação](docs/README.md) · [Visão de Produto (GDD)](docs/01-visao-produto-gdd.md) · [Regras e Engine](docs/02-regras-poker-e-engine.md)
- [IA e Progressão](docs/03-ia-bots-e-progressao.md) · [Design System](docs/04-design-system-e-ui.md) · [Arquitetura Técnica](docs/07-arquitetura-tecnica-e-dados.md)
- [Licença MIT](LICENSE)
