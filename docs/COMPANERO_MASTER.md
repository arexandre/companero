# Compañero — Arquivo Mestre de Produto e Engenharia (Source of Truth)

> **Versão:** 1.0.0  
> **Status:** Aprovado como Baseline de Arquitetura (Pré-Fase 1)  
> **Repositório:** `arexandre/companero`  
> **Última atualização:** 2026-12-23  
> **Papel deste documento:** Fonte única da verdade para decisões de produto, UX, arquitetura Cloudflare, banco de dados, prompts de IA, matemática nutricional, comportamento do mascote e roadmap de entrega. Todo código e PR deve ser rastreável a uma seção deste documento.

---

## 0. Auditoria do Repositório Atual (Baseline)

Antes de qualquer alteração de código, foi realizada uma auditoria completa de todos os 23 arquivos versionados no commit `ac3a805` (`main`).

### 0.1 Inventário Técnico — Estado Atual

| Área | Arquivo(s) | Status | Diagnóstico |
| :--- | :--- | :---: | :--- |
| **Framework & Runtime** | `package.json`, `next.config.mjs`, `tsconfig.json` | `[~]` Parcial | Next.js `15.5.31`, React `19.1.10`, Tailwind `3.4.19`, TypeScript `5.9.3` e `@opennextjs/cloudflare` `^1.21.2` + `wrangler` `4.177.0` já configurados. Falta `lucide-react` e runner de testes (ex.: `vitest`). |
| **Deploy Cloudflare** | `wrangler.toml`, `open-next.config.ts`, `worker.mjs`, `env.d.ts` | `[~]` Precisa correção | Já usa `@opennextjs/cloudflare` (correto), mas possui um bypass manual em `worker.mjs` + configuração `edge` redundante em `open-next.config.ts` e `route.ts`. Bindings `DB` (D1) e `PHOTOS_BUCKET` (R2) estão comentados. |
| **PWA & Layout iOS** | `src/app/layout.tsx`, `src/app/manifest.ts`, `src/app/globals.css` | `[~]` Parcial | Possui `viewportFit: "cover"`, `appleWebApp.capable: true`, `display: "standalone"` e safe-area no `body`. Faltam fonte `Gabarito`, tokens da paleta no `tailwind.config.ts`, ícones PWA (`192x192`, `512x512`, `apple-touch-icon`) e alinhamento de idioma (`lang="es"` atualmente). |
| **Tela Inicial** | `src/app/page.tsx` | `[ ]` Placeholder | Layout estático com valores hardcoded (`consumedToday = 0`), barra simples verde (`emerald-500`) de camada única, botões `Foto` e `Texto` sem ação, sem proteína, sem hidratação e sem lista de refeições. |
| **Mascote** | `src/components/mascot/Companero.tsx`, `public/mascot/README.md` | `[ ]` Placeholder | SVG geométrico improvisado dentro de círculo `bg-amber-100`, apenas 4 estados (`idle`, `morning`, `night_moon`, `happy`), sem carregamento de assets em `public/mascot/`, sem `siesta`, sem estados nutricionais e sem tap reactions. |
| **Motor Calórico** | `src/lib/calories.ts` | `[~]` Parcial | Possui esboço de `calculateCalorieLayers` e `getAdjustedDailyGoal`, mas com `MINIMUM_DAILY_CALORIES = 1200` fixo (não proporcional), sem ciclo semanal segunda–domingo, sem regra anti-crédito falso, sem abatimento prévio da Reserva Bônus e sem testes unitários. |
| **IA Multimodal** | `src/lib/analyze.ts`, `src/app/api/analyze/route.ts` | `[~]` Stub | Proxy básico para `gemini-2.5-flash:generateContent` com validação de payload. **Não possui** System Prompt, Structured Outputs (`responseSchema`), injeção de Contexto Pessoal nem compressão client-side (aceita até 12 MB de base64). |
| **Persistência (D1/R2)** | *(ausente)* | `[ ]` Ausente | Não há pasta `migrations/`, schema SQL, camada de acesso a dados nem rotas CRUD (`/api/meals`, `/api/hydration`, `/api/settings`, `/api/context`). |
| **Segurança** | *(ausente)* | `[ ]` Ausente | Nenhuma trava de acesso. Se publicado hoje, `/api/analyze` ficaria aberto ao público, expondo a cota da `GEMINI_API_KEY`. |

### 0.2 Decisão de Fundação Cloudflare: `@opennextjs/cloudflare` vs. `@cloudflare/next-on-pages`

- **Veredito:** Manter **`@opennextjs/cloudflare`** (já presente no `package.json`). O antigo `@cloudflare/next-on-pages` é legado, obriga todas as rotas dinâmicas a rodarem no Edge Runtime restrito e foi oficialmente substituído pelo adaptador OpenNext para Cloudflare Workers.
- **Correção estrutural obrigatória na Fase 1:**
  1. **Eliminar o `worker.mjs` manual e o split `functions.analyze` (`runtime: "edge"`) em `open-next.config.ts`:**
     - Hoje, `worker.mjs` intercepta `/api/analyze` antes do `nextWorker.fetch()`. Isso cria divergência entre `npm run dev` e produção e **fura qualquer `src/middleware.ts` de autenticação** (deixando `/api/analyze` desprotegido).
     - Além disso, declarar `export const runtime = "edge"` em `src/app/api/analyze/route.ts` força um bundle separado no OpenNext sem benefício real para chamadas de rede (Gemini/D1/R2).
  2. **Arquitetura alvo limpa (sem fricção):**
     - `wrangler.toml`: apontar `main = ".open-next/worker.js"` (gerado diretamente pelo OpenNext) com `compatibility_flags = ["nodejs_compat"]`.
     - `open-next.config.ts`: simplificar para `export default defineCloudflareConfig();`.
     - Rotas App Router (`src/app/api/**/route.ts`): rodar no runtime padrão do OpenNext (Node.js compatível no Worker), acessando `DB`, `PHOTOS_BUCKET` e segredos de forma unificada via `await getCloudflareContext({ async: true })`.
     - Autenticação centralizada em `src/middleware.ts` (ou helper compartilhado nas rotas + middleware), protegendo páginas e todas as APIs de forma idêntica em local (`next dev`), preview (`wrangler dev`) e produção.

---

## 1. Objetivo, Visão e Princípios do Produto

### 1.1 O que é o Compañero
O **Compañero** é um Web App / PWA **mobile-first** (otimizado para Safari no iOS e instalável na tela inicial como aplicativo nativo) de acompanhamento nutricional e calórico pessoal, protagonizado por um **rato amigável, expressivo e de carisma cubano-mexicano**.

### 1.2 Propósito Central
1. **Baixíssimo atrito no registro:** Fotografar o prato ou escrever em linguagem natural em menos de 10 segundos, com memória pessoal que aprende os hábitos do usuário.
2. **Vínculo emocional leve:** Um mascote vivo, discreto e acolhedor que acompanha a rotina (café da manhã, siesta pós-almoço, lua à noite) sem ser intrusivo nem parecer chatbot.
3. **Matemática semanal protetora:** Orçamento calórico inteligente que absorve variações reais da vida (como um jantar fora ou fim de semana) **sem jamais punir o usuário com restrição extrema no dia seguinte**.

### 1.3 Princípios Inegociáveis
- **Zero paywall em configurações básicas:** Todas as metas (calorias, proteínas, hidratação, piso mínimo, reserva bônus) e o Banco de Contexto Pessoal são 100% livres e editáveis.
- **Zero tom punitivo, culpa ou rótulos robóticos:**
  - **Termos estritamente proibidos na UI, mensagens e micro-textos:** `"Modo SOS"`, `"Alerta Extremo"`, `"Falha"`, `"Você falhou"`, `"Excesso crítico"`, `"Punição"`, `"Compensação obrigatória"`, `"Dieta quebrada"`, `"Cuidado!"`.
  - **Tom esperado:** Calmo, acolhedor, objetivo e adulto. Quando passar da meta semanal, o app mostra o número com clareza e serenidade (ex.: *"Acima do combinado da semana — amanhã seguimos leves"*).
- **Zero estética genérica de IA:** Sem fundos dark-blue neon, sem gradientes roxo/azul artificiais, sem excesso de cards brilhantes, gráficos poluídos ou modais com paredes de texto.
- **Idioma da Interface:** Português brasileiro (`pt-BR`) claro e natural na interface, formulários e feedbacks nutricionais; expressões breves em espanhol cubano-mexicano reservadas exclusivamente ao carisma pontual do mascote (ex.: *"Ay, la luna..."*, *"¡Listo!"*, *"Qué rico"*).

---

## 2. Identidade Visual & Experiência Mobile (iOS PWA)

### 2.1 Direção Estética
Ilustração 2D limpa, tátil e carismática, evocando papel quente, cerâmica artesanal e manhãs tranquilas. Superfícies suaves com contraste confortável sob luz solar (uso com o celular à mesa).

### 2.2 Paleta de Cores (Tokens Tailwind)

| Token Semântico | Hex | Uso Principal |
| :--- | :--- | :--- |
| `cream-bg` | `#F7F4EC` | Fundo principal da aplicação e `theme_color` / `background_color` do PWA |
| `cream-surface` | `#FFFDF8` | Cards de refeições, sheets e superfícies elevadas |
| `cream-muted` | `#ECE6D8` | Trilho da barra de progresso, divisores sutis, chips inativos |
| `ink-primary` | `#2B2620` | Textos principais, números de destaque |
| `ink-secondary` | `#6E655A` | Rótulos auxiliares, horários, metadados |
| `terracotta` | `#C86446` | Ação primária (**Foto**), acentos quentes, detalhe do lenço do mascote |
| `terracotta-soft` | `#F4DDD4` | Fundo suave de alertas gentis e Zona 4 (Excedente Semanal — acolhedor, nunca vermelho alarmante) |
| `olive` | `#5F734C` | Zona 2 (Meta Diária Alvo), confirmação de proteína, ícones positivos |
| `olive-soft` | `#DCE5D2` | Zona 1 (Piso Mínimo Seguro) e badges suaves |
| `amber-warm` | `#D49A45` | Zona 3 (Reserva Bônus), estado relaxado / fim de semana |
| `night-blue` | `#2C3E58` | Cenário noturno suave (após 20h), ícone da lua, destaque de hidratação |
| `water-sky` | `#4E82A6` | Barra/indicador discreto de hidratação (`+250 ml` / `+500 ml`) |

### 2.3 Tipografia
- **Fonte principal:** `Gabarito` carregada via `next/font/google` (`weights: ["400", "500", "600", "700"]`, CSS variable `--font-gabarito`).
- **Números:** Sempre aplicar `tabular-nums` em contadores de calorias, gramas, proteínas e mililitros para evitar salto visual ao atualizar valores.

### 2.4 Anatomia da Tela Inicial Limpa (Mobile-First)

```text
┌─────────────────────────────────────┐  <- safe-area-inset-top
│  Compañero         Hoje ▾   [⚙]     │  Header minimalista (seletor de dia + metas/contexto)
├─────────────────────────────────────┤
│  1.240 / 1.750 kcal   (+180 bônus)  │  Resumo calórico enxuto
│  [▓▓▓▓▓▓▓▓▓|▓▓▓░░░░░░|···]          │  Barra multi-camadas (4 zonas)
│  🥩 84 / 120 g   💧 1.250 ml [+250][+500] │  Proteína + Hidratação rápida inline
├─────────────────────────────────────┤
│                                     │
│           ╭───────────╮             │
│           │  (rato)   │  "¡Qué rico!"│  Palco central do Compañero (cenário dinâmico
│           │ Compañero │             │  por horário + tap reactions)
│           ╰───────────╯             │
│                                     │
├─────────────────────────────────────┤
│  ┌─────────────┐   ┌─────────────┐  │
│  │  📷  Foto   │   │ ✎ Escrever  │  │  Dois botões grandes, equilibrados e nativos
│  └─────────────┘   └─────────────┘  │  (min-h 56px, raio 20px, fácil alcance do polegar)
├─────────────────────────────────────┤
│  Refeições de hoje                  │
│  • Café da manhã · 08:15   340 kcal │  Lista limpa, tocável para editar gramas/fração
│  • Almoço · 12:45          680 kcal │  ou excluir/favoritar
│  • Lanche · 16:30          220 kcal │
└─────────────────────────────────────┘  <- safe-area-inset-bottom
```

### 2.5 Requisitos Específicos para iOS Safari PWA
- `manifest.ts` completo com `display: "standalone"`, `orientation: "portrait"`, `icons` (`192x192`, `512x512`, `maskable`) em `public/icons/`.
- `<link rel="apple-touch-icon">` (180x180) configurado via `metadata.icons.apple` no `layout.tsx`.
- `viewportFit: "cover"` + `themeColor` sincronizado (`#F7F4EC` durante o dia; transição suave opcional à noite).
- Uso de `min-h-dvh` e padding explícito com `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`.
- Inputs com `font-size: 16px` (`text-base`) no mobile para **impedir zoom automático do Safari iOS** ao focar campos de texto/gramas.
- `touch-action: manipulation` em botões para eliminar atraso de 300ms e zoom acidental por toque duplo (especialmente nos botões `+250 ml` / `+500 ml` e no tap do mascote).

---

## 3. Arquitetura Técnica (Cloudflare-First)

### 3.1 Visão Geral da Arquitetura

```mermaid
flowchart TD
    IOS["iPhone Safari / PWA<br/>(Next.js Client + Canvas Compressor)"]
    MW["Next.js Middleware<br/>(Cookie HttpOnly HMAC-SHA256)"]
    API["Next.js App Router API<br/>(@opennextjs/cloudflare Worker)"]
    D1[("Cloudflare D1<br/>(SQLite na Borda)")]
    R2[("Cloudflare R2<br/>(Miniaturas Opcionais)")]
    GEM["Google Gemini API<br/>(gemini-2.5-flash Structured Output)"]

    IOS -->|"HTTPS + Cookie"| MW
    MW --> API
    API -->|"Meals, Goals, Hydration, Context"| D1
    API -->|"Opcional Pós-MVP / Miniatura WebP"| R2
    API -->|"Imagem <=300KB ou Texto + Contexto"| GEM
```

### 3.2 Stack e Convenções de Runtime
- **Frontend & BFF:** Next.js 15 (App Router) + React 19 + TypeScript strict + Tailwind CSS + `lucide-react`.
- **Deploy:** Cloudflare Workers via `@opennextjs/cloudflare` (`main = ".open-next/worker.js"`, `compatibility_flags = ["nodejs_compat"]`).
- **Acesso a Bindings:** Centralizado em `src/lib/cf.ts` usando `getCloudflareContext({ async: true })`, garantindo tipagem única com `CloudflareEnv` gerado por `npm run cf-typegen`.
- **Fuso Horário & Datas:** Toda lógica de "hoje" e ciclo semanal (segunda a domingo) usa datas civis locais `YYYY-MM-DD` resolvidas no fuso configurado em `user_settings.timezone` (padrão `America/Sao_Paulo`), nunca truncando UTC cegamente (evita que uma refeição às 22h no Brasil caia no dia seguinte).

### 3.3 Persistência — Schema Cloudflare D1 (`migrations/0001_initial.sql`)

O Safari no iOS pode limpar IndexedDB/LocalStorage após 7 dias sem uso ou sob pressão de memória. Portanto, **Cloudflare D1 é a fonte de verdade de 100% dos dados do usuário**.

```sql
-- 1. Configurações e Metas do Usuário (linha única id = 1 no uso pessoal)
CREATE TABLE IF NOT EXISTS user_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  daily_calorie_goal INTEGER NOT NULL DEFAULT 1750,
  daily_protein_goal INTEGER NOT NULL DEFAULT 120,
  daily_water_goal_ml INTEGER NOT NULL DEFAULT 2500,
  min_floor_ratio REAL NOT NULL DEFAULT 0.75,      -- 0.75 a 0.80 (Piso Mínimo Seguro)
  bonus_cap_ratio REAL NOT NULL DEFAULT 0.20,      -- 0.15 a 0.20 (Teto visual da Reserva Bônus por dia)
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO user_settings (id) VALUES (1);

-- 2. Banco de Contexto Pessoal (Memória + Autocomplete + Calibração da IA)
CREATE TABLE IF NOT EXISTS personal_context (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'item' CHECK (kind IN ('item', 'meal')),
  name TEXT NOT NULL,                               -- Nome exibido (ex.: "Pão francês", "Meu café padrão")
  normalized_name TEXT NOT NULL UNIQUE,             -- lowercase sem acentos para matching instantâneo
  aliases TEXT NOT NULL DEFAULT '[]',               -- JSON array de sinônimos
  default_grams REAL NOT NULL,
  default_unit_label TEXT,                          -- Ex.: "1 unidade", "1 lata (350ml)", "1 colher cheia"
  calories INTEGER NOT NULL,                        -- Calorias na porção padrão
  protein REAL NOT NULL DEFAULT 0,
  carbs REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0,
  items_snapshot TEXT,                              -- Se kind='meal', JSON dos itens componentes
  is_favorite INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 1,
  last_used_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_personal_context_rank ON personal_context(is_favorite DESC, usage_count DESC, last_used_at DESC);

-- 3. Cabeçalho de Refeições
CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY,                              -- UUID v4
  local_date TEXT NOT NULL,                         -- YYYY-MM-DD (data civil local no timezone do usuário)
  logged_at TEXT NOT NULL DEFAULT (datetime('now')),-- Timestamp ISO/UTC do registro
  label TEXT NOT NULL,                              -- Ex.: "Almoço", "Café da manhã", "Lanche"
  source TEXT NOT NULL CHECK (source IN ('photo', 'text', 'quick')),
  raw_input TEXT,                                   -- Texto original digitado, se aplicável
  fraction_numerator INTEGER NOT NULL DEFAULT 1,    -- Fração aplicada (ex.: 1 de 8 -> 1/8)
  fraction_denominator INTEGER NOT NULL DEFAULT 1,
  fraction_multiplier REAL NOT NULL DEFAULT 1.0,    -- Multiplicador proporcional (ex.: 0.125)
  photo_r2_key TEXT,                                -- Opcional (null no fluxo efêmero do MVP)
  total_calories INTEGER NOT NULL DEFAULT 0,
  total_protein REAL NOT NULL DEFAULT 0,
  total_carbs REAL NOT NULL DEFAULT 0,
  total_fat REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_meals_local_date ON meals(local_date, logged_at);

-- 4. Itens Individuais de Cada Refeição (editáveis por gramas)
CREATE TABLE IF NOT EXISTS meal_items (
  id TEXT PRIMARY KEY,
  meal_id TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grams REAL NOT NULL,
  base_grams REAL NOT NULL,                         -- Gramas da peça inteira antes da fração
  calories INTEGER NOT NULL,
  protein REAL NOT NULL DEFAULT 0,
  carbs REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0,
  kcal_per_100g REAL NOT NULL DEFAULT 0,            -- Permite recálculo instantâneo ao editar gramas
  protein_per_100g REAL NOT NULL DEFAULT 0,
  carbs_per_100g REAL NOT NULL DEFAULT 0,
  fat_per_100g REAL NOT NULL DEFAULT 0,
  context_item_id TEXT REFERENCES personal_context(id) ON DELETE SET NULL,
  was_user_edited INTEGER NOT NULL DEFAULT 0,       -- 1 se corrigido pelo usuário
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_meal_items_meal_id ON meal_items(meal_id, sort_order);

-- 5. Hidratação Rápida
CREATE TABLE IF NOT EXISTS hydration_logs (
  id TEXT PRIMARY KEY,
  local_date TEXT NOT NULL,                         -- YYYY-MM-DD (data civil local)
  amount_ml INTEGER NOT NULL,                       -- Ex.: 250, 500
  logged_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_hydration_local_date ON hydration_logs(local_date, logged_at);

-- 6. Status de Fechamento Diário (suporte à regra anti-crédito falso)
CREATE TABLE IF NOT EXISTS daily_status (
  local_date TEXT PRIMARY KEY,                      -- YYYY-MM-DD (data civil local)
  is_closed INTEGER NOT NULL DEFAULT 0,             -- 1 se o usuário marcou o dia como encerrado
  closed_at TEXT
);
```

### 3.4 Storage de Mídia (Cloudflare R2)
- **Estratégia MVP (Efêmera por padrão):** A foto comprimida no navegador é enviada em `POST /api/analyze`, processada em memória pelo Worker junto ao Gemini e **descartada após a resposta**. Isso garante latência mínima, zero acúmulo de storage desnecessário e máxima privacidade.
- **Evolução Preparada (R2 opcional):** O binding `PHOTOS_BUCKET` ficará declarado no `wrangler.toml` e tipado em `env.d.ts`, e a coluna `meals.photo_r2_key` já nasce no schema. Quando habilitado por flag/opção do usuário, o cliente envia uma miniatura leve (`<= 400px`, WebP `q=0.70`, ~25–45 KB) salva em `meals/{YYYY-MM-DD}/{meal_id}.webp` e servida via rota autenticada `/api/photos/[key]` (nunca bucket público aberto).

### 3.5 Compressão Client-Side Obrigatória (`src/lib/image-compress.ts`)
Fotos tiradas no iPhone podem ter 4–12 MB e vir em formato HEIC/HEIF ou com orientação EXIF rotacionada. **Nunca enviar o arquivo cru para `/api/analyze`.**

Pipeline obrigatório no navegador antes do `fetch`:
1. **Leitura e Compatibilidade iOS:**
   - Usar `<input type="file" accept="image/*" capture="environment" />` (ou sem `capture` forçado para permitir câmera **e** galeria no iOS — recomendado deixar `accept="image/*"` para o menu nativo do iOS oferecer *"Tirar Foto"* e *"Fototeca"*).
   - No Safari iOS, arquivos HEIC selecionados via `<input>` já são transcodificados para JPEG pelo próprio sistema operacional ou decodificáveis via `createImageBitmap`; incluir fallback amigável caso um navegador desktop/terceiro envie HEIC não suportado pelo Canvas.
2. **Redimensionamento & Compressão via `<canvas>`:**
   - Dimensão máxima do maior lado: **`1024 px`** (excelente acuidade para visão de comida no Gemini, com ~80% menos tokens/bytes que 4032px).
   - Exportar preferencialmente em `image/jpeg` (qualidade `0.78`, garantindo compatibilidade 100% com Safari iOS e Gemini; fallback `image/webp` quando disponível).
   - Se o blob ainda exceder `350 KB`, realizar um segundo passe com qualidade `0.65` e lado máximo `896 px`.
   - Limite de segurança no backend (`/api/analyze`): reduzir teto atual de `12_000_000` bytes para `1_500_000` caracteres base64 (~1,1 MB), rejeitando payloads abusivos.

### 3.6 IA Multimodal — Google Gemini (`gemini-2.5-flash`) + Structured Outputs

#### Configuração da Chamada
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`
- Cabeçalho de autenticação: `x-goog-api-key: <GEMINI_API_KEY>` (secret no Cloudflare Workers).
- Parâmetros obrigatórios em `generationConfig`:
  - `temperature: 0.2` (consistência e baixa variância em estimativas nutricionais).
  - `responseMimeType: "application/json"`.
  - `responseSchema`: JSON Schema estrito validado também em runtime no servidor antes de retornar ao cliente.

#### System Prompt Oficial (Visão + Calibração Espacial + Comida Brasileira/Caseira)

```text
Você é o motor de análise nutricional do aplicativo Compañero.
Seu papel é estimar alimentos, pesos em gramas e macronutrientes a partir de fotos de refeições e/ou descrições em português brasileiro, com foco especial na culinária brasileira e caseira (arroz branco/integral, feijão carioca/preto com caldo, farofa, bife acebolado, frango grelhado/desfiado, ovo mexido/frito, pão francês, tapioca, cuscuz, açaí, bolos caseiros, salgados, PF, marmitex, etc.).

REGRAS DE CALIBRAÇÃO ESPACIAL (OBRIGATÓRIO ANTES DE PREENCHER OS ITENS):
1. Primeiro, procure objetos de referência de escala na imagem:
   - Mão ou dedos do usuário (palma ~8–9 cm de largura)
   - Talheres padrão (colher de sopa ~19–20 cm, garfo ~19 cm, faca ~21 cm)
   - Latas de refrigerante/energético (350 ml ≈ 12,2 cm altura × 6,6 cm diâmetro)
   - Copo americano (190 ml ≈ 9,3 cm altura)
   - Prato raso brasileiro padrão (~24–26 cm de diâmetro) ou marmitex (P/M/G)
   - Embalagens comerciais com gramatura legível
2. Se NÃO houver referência óbvia de escala, execute raciocínio espacial passo a passo no campo `spatial_reasoning`:
   - Estime o tipo e a profundidade do recipiente (prato raso, fundo, tigela, travessa, forma).
   - Avalie a altura da pilha/camada de cada alimento e sua densidade aparente (ex.: folhas leves vs. arroz compactado vs. carne densa).
   - Considere gorduras/óleos de preparo visíveis (brilho de azeite/óleo, empanado, molhos cremosos, queijo gratinado) e inclua como item ou ajuste calórico realista.
   - Verifique a proporção relativa entre os itens do prato para evitar superestimar ou subestimar o peso total.
3. Peça inteira vs. porção individual:
   - Se a foto mostrar uma peça inteira compartilhável (bolo inteiro, pizza inteira, travessa de lasanha, torta inteira), estime os valores da PEÇA INTEIRA e marque `is_whole_dish: true` e sugira uma fração típica em `suggested_fraction` (ex.: `1/8` para pizza/bolo, `1/6` para torta/travessa). Caso seja um prato individual, marque `is_whole_dish: false`.
4. Memória Pessoal do Usuário:
   - Quando o prompt incluir `CONTEXTO_PESSOAL_USUARIO`, priorize os pesos e valores nutricionais que o próprio usuário já calibrou sempre que o alimento corresponder.
5. Regras de saída:
   - Responda EXCLUSIVAMENTE no JSON definido pelo schema.
   - Use nomes simples, curtos e naturais em português brasileiro (ex.: "Arroz branco cozido", "Feijão carioca com caldo", "Peito de frango grelhado").
   - Nunca invente itens invisíveis sem justificativa, mas considere óleo de preparo quando evidente (fritura/refogado).
   - Arredonde calorias para inteiros e macros para 1 casa decimal.
```

#### Schema de Resposta Estruturada (`AnalyzeStructuredResult`)

```json
{
  "is_food": true,
  "non_food_reason": null,
  "confidence": "high",
  "reference_object_detected": "garfo",
  "spatial_reasoning": "Garfo padrão ao lado confirma prato raso de ~25 cm. Arroz branco em camada média (~130 g) acompanhado de filé grelhado com leve brilho de azeite.",
  "meal_title": "Almoço",
  "is_whole_dish": false,
  "suggested_fraction": { "numerator": 1, "denominator": 1 },
  "items": [
    {
      "name": "Arroz branco cozido",
      "base_grams": 130,
      "kcal_per_100g": 128,
      "protein_per_100g": 2.5,
      "carbs_per_100g": 28.1,
      "fat_per_100g": 0.2,
      "matched_context_id": null
    }
  ]
}
```

### 3.7 Segurança Básica (Trava de Acesso Pessoal)
Antes de qualquer exposição pública em produção, o app deve proteger a `GEMINI_API_KEY` e os dados pessoais no D1 com uma trava simples e sem fricção:
- **Secrets no Cloudflare Worker (`wrangler secret put`):**
  - `APP_PIN_HASH`: hash SHA-256 (puro ou `salt:hex`) do **PIN numérico pessoal de 6 dígitos** definido pelo usuário, verificado em tempo constante.
  - `SESSION_SECRET`: segredo aleatório de 32+ bytes para assinar tokens de sessão.
- **Fluxo de Autenticação:**
  - Rota pública: `/unlock` (tela acolhedora e minimalista com input numérico `inputMode="numeric"` / `autoComplete="one-time-code"` de 6 dígitos) e `POST /api/auth/unlock` / `POST /api/auth/logout`.
  - Em caso de sucesso, emite cookie `companero_session`:
    - `HttpOnly; SameSite=Lax; Secure` (em produção); `Path=/; Max-Age=2592000` (30 dias — evita pedir PIN toda hora no PWA instalado no iPhone).
    - Valor: `<exp_timestamp>.<hmac_sha256_base64url>` assinado via Web Crypto API (`crypto.subtle`).
  - `src/middleware.ts`: intercepta todas as rotas de páginas e `/api/*` com whitelist explícita para `/unlock`, `/api/auth/unlock`, `/api/auth/logout`, `/manifest.webmanifest`, `/icons/*`, `/mascot/*`, `/favicon.ico`, `/apple-touch-icon.png` e `/_next/*`.
    - Se for requisição de página sem cookie válido → redirect `307` para `/unlock`.
    - Se for requisição `/api/*` sem cookie válido → `401 Unauthorized` JSON.
  - **Arquitetura Multi-usuário Interna (Zero UI de cadastro):**
    - A interface não exibe tela de cadastro, seleção de conta ou troca de perfil — `/unlock` mantém apenas o teclado de PIN numérico de 6 dígitos.
    - Internamente, todas as tabelas D1 (`user_settings`, `personal_context`, `meals`, `meal_items`, `hydration_logs`, `daily_status`) são isoladas por `user_id` (`migrations/0002_internal_users.sql`), vinculadas à tabela `users` (com seed padrão `id = 'owner'`).
    - O `/api/auth/unlock` valida o PIN contra `APP_PIN_HASH` / `APP_PASSCODE_HASH` (mapeando para `'owner'`) ou contra `users.pin_hash` de usuários ativos no D1, emitindo `{ uid, exp }` dentro do cookie HMAC-SHA256. Todas as queries em `src/lib/db.ts` e todas as rotas `/api/*` filtram estritamente pelo `uid` da sessão.
    - Para provisionar um eventual 2º usuário no futuro, basta inserir na tabela `users` via Wrangler D1 (`INSERT INTO users (id, display_name, pin_hash) VALUES ('partner', 'Nome', '<sha256_do_pin_6_digitos>');`).
  - **Modo Desenvolvimento Local:** Se `APP_PIN_HASH` ou `SESSION_SECRET` não estiverem definidos *e* `NODE_ENV !== "production"`, permite acesso direto para dev local suave; em produção, falha fechado (`503` / bloqueado) para nunca expor o app acidentalmente.
  - **Proteção contra força bruta:** Bloqueio temporário de **15 minutos** após **5 erros consecutivos** de PIN + comparação em tempo constante do hash.

---

## 4. Funcionalidades Core (Escopo MVP / V1)

### 4.1 Fluxo Principal — Foto do Prato (Visão + Calibração)
- **Entrada:** Botão **Foto** na base da tela inicial abre o seletor nativo do iOS (Câmera ou Fototeca).
- **Processamento:**
  1. Compressão client-side (`<= 1024px`, `<= 350 KB`).
  2. Envio para `POST /api/analyze` acompanhado de `mode: "photo"`, horário atual (para sugerir `Café da manhã / Almoço / Lanche / Jantar`) e legenda opcional rápida (ex.: *"frango feito na airfryer"*).
  3. O backend busca os top 20 itens do `personal_context` no D1 e injeta no prompt do Gemini.
- **Modal Pós-Análise (Revisão Rápida):**
  - **Seletor de Fração da Peça Inteira:** Sempre acessível (e destacado automaticamente quando `is_whole_dish === true`). Opções de 1 toque: `Inteiro (1/1)`, `1/2`, `1/4`, `1/6`, `1/8` e `Outro` (fração customizada `a/b`, ex.: `2/8`, `1/10` ou `%`).
    - Ao alterar a fração, todos os itens têm `grams = round(base_grams * fator)` e calorias/macros recalculados proporcionalmente em tempo real, preservando `base_grams` para permitir trocar de fração sem erro de arredondamento acumulado.
  - **Ajuste Fino por Gramas:** Cada item exibido em linha limpa com input numérico de gramas (`inputMode="decimal"`, `text-base`) e botões rápidos `-10g / +10g` (ou edição direta), recalculando calorias/proteína/carbo/gordura instantaneamente a partir de `kcal_per_100g`.
  - **Edição de Composição:** Possibilidade de excluir qualquer item identificado erroneamente, adicionar novo item do Banco de Contexto Pessoal ou manual, e editar o rótulo da refeição.
  - **Persistência e Aprendizado:** Ao tocar em **Salvar refeição**, grava em `meals` + `meal_items` no D1. Se o usuário corrigiu gramas ou calorias de um item, oferece/atualiza silenciosamente o `personal_context` com a referência calibrada.

**Critérios de Aceite (4.1):**
- [ ] Foto de 8 MB do iPhone é comprimida no cliente para `<= 350 KB` antes da requisição de rede.
- [ ] Resposta da IA segue rigorosamente o JSON Schema, sem parsing frágil de markdown.
- [ ] Selecionar `1/8` em um bolo de 2.400 kcal atualiza o total para exatamente `300 kcal` e volta para `2.400 kcal` ao voltar para `1/1` sem drift de arredondamento.
- [ ] Editar gramas de um item individual atualiza imediatamente o total da refeição e persiste no D1.

---

### 4.2 Fluxo Paralelo (Nativo, Não Exceção) — Registro por Texto
- **Entrada:** Botão **Escrever** na base da tela inicial (mesmo peso visual e acessibilidade que **Foto**).
- **Camada 1 — Consulta Prévia ao Banco de Contexto Pessoal (Custo Zero de IA):**
  - Ao abrir o sheet de texto, exibe imediatamente chips de **Favoritos e Recentes** do `personal_context` (ex.: *"Café com leite"*, *"2 ovos mexidos"*, *"Energético zero"*).
  - Conforme o usuário digita, busca instantaneamente no `personal_context` carregado/indexado. Se o usuário selecionar 1 ou mais itens conhecidos, registra direto no D1 com **zero chamada ao Gemini** (`source: "quick"`).
- **Camada 2 — Entrada Livre com IA (`source: "text"`):**
  - Para frases livres ou compostas (ex.: *"1 lata de energético zero, 2 ovos mexidos e 1 pão francês"*), o botão **Analisar** envia o texto para `POST /api/analyze`.
  - O backend injeta no prompt os top itens/pesos corrigidos do `personal_context` (priorizando itens com palavras-chave coincidentes com a frase).
  - O resultado abre o **mesmo Modal Pós-Análise** (permite ajustar gramas, fração ou excluir antes de confirmar).

**Critérios de Aceite (4.2):**
- [ ] Registrar um item já existente no Banco de Contexto Pessoal via chip/autocomplete funciona sem chamar `/api/analyze`.
- [ ] Frase composta com 3 itens retorna os 3 itens separados com gramas, calorias e macros coerentes e editáveis.
- [ ] Se o usuário já corrigiu anteriormente *"pão francês"* para `55 g / 165 kcal`, a análise textual seguinte respeita essa calibração.

---

### 4.3 Banco de Contexto Pessoal Editável
- **Captura Automática:** Sempre que o usuário altera o peso padrão ou calorias de um item no Modal Pós-Análise (ou marca a estrela de favorito em uma refeição/item), o app cria ou atualiza a entrada correspondente em `personal_context` no D1.
- **Gerenciamento Dedicado:** Acessível pelo ícone de engrenagem/caderno no topo da Home (sem poluir a tela inicial):
  - Busca por nome.
  - Lista com filtro de **Favoritos** e **Mais usados**.
  - Edição completa de nome, porção padrão (ex.: *"1 pão francês"* = `55 g`), calorias e macros.
  - Criação manual de item ou refeição salva (ex.: *"Meu whey com leite"*) e exclusão.

**Critérios de Aceite (4.3):**
- [ ] Correções feitas em uma refeição ficam disponíveis no autocomplete imediatamente após salvar.
- [ ] Usuário consegue criar, editar, favoritar e remover entradas do Banco de Contexto Pessoal com persistência real no D1.

---

### 4.4 Sistema de Metas, Barra Multi-Camadas e Proteção Anti-Fome (`src/lib/calories.ts`)

#### Metas Editáveis (Padrão Inicial)
- **Meta Diária Alvo (`dailyCalorieGoal`):** `1.750 kcal/dia` (100% editável).
- **Meta de Proteína (`dailyProteinGoal`):** `120 g/dia` (100% editável).
- **Piso Mínimo Seguro (`minFloorRatio`):** `75%` a `80%` da meta diária (padrão `75%` → `1.313 kcal` para meta de `1.750 kcal`; editável dentro da faixa saudável `75%–80%`, nunca abaixo de `1.200 kcal` como piso absoluto de segurança caso a meta seja muito baixa).
- **Reserva Bônus (`bonusCapRatio`):** `+15%` a `+20%` acima da meta diária na escala visual da barra (padrão `+20%` → até `+350 kcal` visuais na Zona 3; saldo semanal pode acumular acima disso respeitando o teto visual).

#### As 4 Zonas da Barra Diária Multi-Camadas

```text
0 kcal             Piso (75–80%)         Meta Alvo (100%)    +Reserva Bônus     Excedente
├──────────────────────┼──────────────────────┼──────────────────┼─────────────────┤
│  Zona 1: Piso Seguro │  Zona 2: Meta Alvo   │ Zona 3: Bônus    │ Zona 4: Exced.  │
│  (olive-soft)        │  (olive)             │ (amber-warm)     │ (terracotta-soft)│
└──────────────────────┴──────────────────────┴──────────────────┴─────────────────┘
                       ▲ marca sutil de piso  ▲ marca da meta
```

1. **Zona 1 — Piso Mínimo Seguro (`0` até `minSafeFloor`):**
   - Marca vertical sutil na barra em `75%`–`80%` da meta. Comunica com delicadeza o mínimo energético necessário para manter disposição e estabilidade glicêmica.
2. **Zona 2 — Meta Diária Alvo (`minSafeFloor` até `effectiveDailyGoal`):**
   - Faixa principal do dia. `effectiveDailyGoal` é a meta do dia já considerando eventual diluição suave da semana (sempre `>= minSafeFloor`).
3. **Zona 3 — Reserva Bônus (`effectiveDailyGoal` até `effectiveDailyGoal + availableWeeklyBonus`):**
   - Alimentada pelas economias saudáveis de dias anteriores da mesma semana (segunda a domingo).
   - **Regra Anti-Crédito Falso:** Um dia anterior `d` só contribui para a Reserva Bônus se:
     1. O dia já foi encerrado (data `< hoje` ou `daily_status.is_closed = 1`), **E**
     2. O consumo total daquele dia atingiu **pelo menos o Piso Mínimo Seguro** (`consumed[d] >= minSafeFloor`).
     - *Por quê?* Evita que um dia esquecido sem registros (`0 kcal`) ou um dia de jejum extremo gere `+1.750 kcal` falsas de bônus.
   - Crédito gerado por um dia elegível: `saving(d) = Math.max(0, effectiveGoal(d) - consumed(d))`.
4. **Zona 4 — Excedente Semanal (acima de `effectiveDailyGoal + availableWeeklyBonus`):**
   - Aparece em terracota suave quando o consumo supera o teto do dia somado à Reserva Bônus disponível, indicando com clareza e sem culpa que o orçamento semanal total foi ultrapassado.

#### Regra Matemática de Proteção contra Fome (Ciclo Segunda a Domingo)

Seja a semana definida de **Segunda (`dayIndex = 0`) a Domingo (`dayIndex = 6`)**, com `dailyGoal = G` e `minSafeFloor = F = Math.round(G * minFloorRatio)`:

1. **Processamento sequencial dia a dia (`d = 0 .. todayIndex`):**
   - Mantém dois acumuladores semanais:
     - `bonusPool`: saldo de economias saudáveis acumuladas (inicia em `0` na segunda-feira).
     - `pendingDebt`: excedente líquido ainda a diluir nos dias restantes da semana (inicia em `0` na segunda-feira).
2. **Cálculo do Teto Diário Ajustado no dia `d` (`effectiveGoal(d)`):**
   - Se `pendingDebt === 0`: `effectiveGoal(d) = G`.
   - Se `pendingDebt > 0`:
     - `daysIncludingToday = 7 - d` (quantidade de dias restantes na semana incluindo o dia `d`).
     - `dailyReduction = Math.ceil(pendingDebt / daysIncludingToday)`.
     - **`effectiveGoal(d) = Math.max(F, G - dailyReduction)`** *(TRAVA INEGOCIÁVEL ANTI-FOME: nunca abaixo do Piso Mínimo Seguro `F`)*.
     - A parcela efetivamente absorvida pelo dia `d` é `absorbedToday = G - effectiveGoal(d)`.
3. **Fechamento do dia `d` (quando `d < todayIndex` ou `is_closed`):**
   - Delta do dia em relação ao teto ajustado: `diff = consumed(d) - effectiveGoal(d)`.
   - **Caso A — Consumiu abaixo ou igual ao teto (`diff <= 0`):**
     - `pendingDebt = Math.max(0, pendingDebt - absorbedToday)`.
     - Se `consumed(d) >= F` *(regra anti-crédito falso)*:
       - `saving = effectiveGoal(d) - consumed(d)`.
       - Se ainda houver `pendingDebt > 0`, a economia abate `pendingDebt` primeiro; o restante vai para `bonusPool`.
   - **Caso B — Excedeu o teto (`diff > 0`):**
     - **Passo 1 (Obrigatório):** Abate primeiro da `bonusPool`:
       - `usedFromBonus = Math.min(diff, bonusPool)`
       - `bonusPool -= usedFromBonus`
       - `remainingExcess = diff - usedFromBonus`
     - **Passo 2 (Obrigatório):** Se ainda restar `remainingExcess > 0`:
       - `pendingDebt = Math.max(0, pendingDebt - absorbedToday) + remainingExcess`
       - Esse `pendingDebt` será diluído nos dias restantes (`d+1 .. 6`), **sempre travado em `>= F`**.
       - Se o excedente for tão alto que nem diluindo até domingo cabe acima do piso `F`, a diferença fica registrada como `weeklyExcess` (informativo e acolhedor), **sem nunca empurrar nenhum dia abaixo de `F`**.

#### Exemplo Numérico Verificável (`G = 1.750`, `F = 1.313` [75%])
- **Cenário 1 (Com Reserva Bônus):** Segunda come `1.550 kcal` (≥ 1.313 → gera `+200` bônus). Terça come `1.600 kcal` (≥ 1.313 → gera `+150` bônus; `bonusPool = 350`). Quarta come `2.250 kcal` (`+500 kcal` acima da meta).
  - Passo 1: Abate `350 kcal` da `bonusPool` (`bonusPool → 0`).
  - Passo 2: Restam `150 kcal` para diluir em 4 dias (Quinta a Domingo) → `-38 kcal/dia` → teto de Quinta a Domingo = **`1.712 kcal/dia`** (suave e imperceptível!).
- **Cenário 2 (Excedente grande sem Bônus):** Segunda sem bônus come `2.250 kcal` (`+500 kcal`).
  - Diluído em 6 dias (Terça a Domingo): `ceil(500 / 6) = 84 kcal/dia` → teto ajustado = **`1.666 kcal/dia`** (muito acima do piso `1.313`).
- **Cenário 3 (Sábado com excedente extremo de `+1.000 kcal` sem Bônus):**
  - Resta apenas Domingo (1 dia). Sem trava, Domingo cairia para `750 kcal` (inaceitável!).
  - **Com a Trava Anti-Fome:** Domingo trava em **`1.313 kcal`** (`F`), absorvendo `437 kcal` e registrando `563 kcal` como Excedente Semanal — zero fome extrema.

**Critérios de Aceite (4.4):**
- [ ] Módulo `src/lib/calories.ts` 100% puro, determinístico e coberto por suíte de testes unitários cobrindo os 3 cenários acima + regra anti-crédito falso + borda de domingo.
- [ ] Nenhum cálculo em nenhum dia da semana retorna `effectiveDailyGoal < minSafeFloor`.

---

### 4.5 Hidratação Rápida
- Integrada diretamente no bloco superior da tela inicial (abaixo da barra calórica).
- Exibe total atual vs. meta diária editável (padrão `2.500 ml`), mini-barra em `water-sky` e dois botões táteis de 1 toque: **`+250 ml`** e **`+500 ml`**.
- Ao tocar, aplica atualização otimista imediata na UI + `POST /api/hydration` no D1, com botão discreto *"Desfazer"* por 4 segundos (ou remoção do último registro) em caso de toque acidental.

**Critérios de Aceite (4.5):**
- [ ] Toque em `+250 ml` ou `+500 ml` reflete na tela em `< 50 ms` (otimista) e persiste após reload no D1.
- [ ] Meta de água editável nas configurações.

---

## 5. Alma, Identidade e Matriz de Estados do Mascote ("Compañero")

### 5.1 Identidade Visual & Arquitetura de Assets
- **Personagem:** Rato amigável de proporções arredondadas e acolhedoras, com traço 2D limpo e um detalhe cultural cubano-mexicano sutil (**lenço terracota no pescoço** ou **guayabera clara**).
- **Diretório de Assets (`public/mascot/`):** O componente `src/components/mascot/Companero.tsx` deve renderizar ilustrações em PNG/WebP com fundo transparente (nunca depender de desenhos improvisados complexos em SVG puro) acompanhadas de micro-animações CSS leves (`@keyframes` de respiração, balanço suave, brilho da lua, coração flutuante).

| Arquivo em `public/mascot/` | Pose / Estado | Descrição Visual |
| :--- | :--- | :--- |
| `idle.webp` (ou `.png`) | `idle` | Em pé, relaxado, sorriso leve, respiração suave (CSS). |
| `morning_coffee.webp` | `morning_coffee` | Bocejando devagar segurando uma xícara vazia na mão. |
| `siesta.webp` | `siesta` | Cochilando sereno encostado numa almofada após o almoço. |
| `night_moon.webp` | `night_moon` | Pose sonhadora olhando para uma lua discreta no canto superior do cenário. |
| `happy_energetic.webp` | `happy_energetic` | Animado, olhos brilhando, energia boa (dentro da meta / batendo proteína). |
| `bonus_relaxed.webp` | `bonus_relaxed` | Descontraído, curtindo junto com calma (usando Reserva Bônus). |
| `full_reflective.webp` | `full_reflective` | De barriga cheia / pensativo e tranquilo (excedente semanal, zero julgamento). |

> **Fallback durante desenvolvimento (antes das ilustrações finais):** Enquanto os arquivos `.webp`/`.png` não estiverem em `public/mascot/`, o componente verifica/trata `onError` exibindo um emblema ilustrado provisório limpo e estilizado na paleta quente (indicando o nome da pose), permitindo testar 100% da máquina de estados e animações sem quebrar o layout.

### 5.2 Rituais por Horário (Easter Eggs Discretos)
Avaliados usando a hora local do usuário (`user_settings.timezone`):
- **Manhã (`05:00`–`10:59`, e `0` refeições registradas hoje):** Pose `morning_coffee` (bocejando com xícara vazia — convite gentil para quebrar o jejum).
- **Pós-almoço (`13:00`–`15:00`, e há ao menos 1 refeição registrada entre `11:00` e `15:00`):** Pose `siesta` (cochilando na almofada).
- **Noite (`20:00`–`04:59`):** Cenário ganha fundo suavemente tingido de `night-blue` (sutil, em halo/moldura, mantendo a legibilidade da página) + lua discreta + pose `night_moon`.

### 5.3 Estados Nutricionais Orgânicos
- **Animado e energético (`happy_energetic`):** Consumiu pelo menos o Piso Mínimo Seguro (`>= minSafeFloor`), está dentro da Meta Diária (`<= effectiveDailyGoal`) **OU** atingiu `>= 85%` da meta diária de proteína.
- **Relaxado curtindo junto (`bonus_relaxed`):** Está na **Zona 3** (utilizando a Reserva Bônus acumulada dentro do orçamento semanal).
- **Barriga cheia / pensativo (`full_reflective`):** Entrou na **Zona 4** (excedeu o limite semanal total). Expressão calma e empática, jamais triste, brava ou culpabilizadora.

### 5.4 Interações ao Toque (Tap Reactions)
Tocar no Compañero dispara aleatoriamente (evitando repetir a mesma reação duas vezes seguidas) uma de **5 micro-animações CSS leves** (duração `1.2s–2.2s`):
1. `wiggle_ears`: balanço rápido e fofo simulando mexer orelhas/bigodes.
2. `latin_step`: passinho rápido lateral com leve inclinação rítmica.
3. `wave`: aceno caloroso com leve salto elástico.
4. `send_heart`: coração terracota minimalista subindo suavemente ao lado.
5. `warm_nod`: inclinação amigável acompanhada de um micro-texto raro.

### 5.5 Micro-Textos Humanos (Política Anti-Chatbot)
- **Frequência:** Raros (exibidos apenas em transições relevantes, rituais ou ~30% dos toques — nunca fixos o tempo todo nem longos).
- **Limite rígido:** **Máximo 4 palavras**, em balão discreto que some automaticamente após 3–4 segundos.
- **Exemplos aprovados:**
  - Manhã: *"¿Un cafecito?"* / *"Bom dia, devagar."*
  - Pós-almoço (siesta): *"Hora da siesta..."* / *"Pausa merecida."*
  - Noite: *"Ay, la luna..."* / *"Boa noite."*
  - Registro salvo: *"¡Listo!"* / *"Anotado com carinho."* / *"Qué rico!"*
  - Meta/Proteína: *"Forte hoje!"* / *"No ritmo certo."*
  - Reserva Bônus: *"Aproveita sem pressa."* / *"Você guardou isso."*
  - Excedente semanal: *"Barriguinha cheia."* / *"Amanhã seguimos leves."*
  - Hidratação: *"Água boa!"* / *"Refrescante."*

### 5.6 Matriz de Prioridade de Estados (Resolução Determinística)

Para evitar qualquer conflito visual (ex.: usuário registra um almoço pesado às 13h30 ou toca no mascote às 21h), a função pura `resolveMascotState(context)` em `src/lib/mascot.ts` segue esta hierarquia estrita:

| Prioridade | Camada | Condição de Disparo | Pose / Ação | Duração / Comportamento |
| :---: | :--- | :--- | :--- | :--- |
| **1 (Máxima)** | **Reação Temporária (Evento/Toque)** | Usuário tocou no mascote (`tap`), salvou refeição (`meal_logged`) ou registrou água (`water_logged`). | Sobrepõe animação CSS de reação (+ micro-texto opcional) mantendo a pose base ou usando `happy_energetic` no registro. | `2.0s` a `3.5s`, depois retorna automaticamente à camada inferior. |
| **2** | **Estado Nutricional de Destaque** | (a) Zona 4 ativa (`excess > 0`) → `full_reflective`<br>(b) Zona 3 ativa (`weeklyBonusUsed > 0`) → `bonus_relaxed`<br>(c) Proteína `>= 90%` ou calorias na Zona 2 (`minSafeFloor <= consumed <= effectiveGoal`) e fora dos horários de ritual exclusivo → `happy_energetic` | Pose nutricional correspondente. | Permanece ativa enquanto a condição nutricional for verdadeira (exceto quando sobreposta pela Prioridade 1; à noite após 20h, o cenário lunar discreto coexiste com a pose se houver excedente/bônus). |
| **3** | **Ritual de Horário** | (a) `05:00–10:59` e `mealsCount === 0` → `morning_coffee`<br>(b) `13:00–15:00` e almoço registrado entre `11:00–15:00` (e não em Zona 4) → `siesta`<br>(c) `20:00–04:59` (e não em Zona 3/4) → `night_moon` | Pose de ritual + adereço de cenário (ex.: lua discreta à noite). | Ativa durante a janela horária e condição de contexto. |
| **4 (Base)** | **Idle Padrão** | Nenhuma das condições acima ativa. | `idle` | Respiração suave contínua em CSS. |

> **Nota sobre sobreposição noturna:** Após `20:00`, o *cenário* ganha a lua discreta independentemente do estado nutricional, enquanto a *pose* respeita a prioridade (se estiver tranquilo/dentro da meta, usa `night_moon`; se estiver em Zona 3 ou 4, mantém a pose nutricional com a lua no cenário).

---

## 6. Roadmap em Fases e Checklist Vivo (Status Atual vs. Alvo)

**Legenda:** `[x]` Concluído · `[~]` Parcial / Requer ajuste · `[ ]` Pendente

### Fase 1 — Fundação & Deploy (Cloudflare Estável + D1 + Auth + Design System)
- [x] Adaptador `@opennextjs/cloudflare` consolidado — `worker.mjs` manual e `runtime = "edge"` removidos; `open-next.config.ts` simplificado para `defineCloudflareConfig()` e `wrangler.toml` apontando para `main = ".open-next/worker.js"`.
- [x] Bindings D1 (`DB` com placeholder local + `migrations_dir`) e R2 (`PHOTOS_BUCKET` opcional tipado) configurados em `wrangler.toml`, `env.d.ts`, `src/lib/cf.ts` e `next.config.mjs` (`initOpenNextCloudflareForDev()`).
- [x] Criada `migrations/0001_initial.sql` com as 6 tabelas (`user_settings`, `personal_context`, `meals`, `meal_items`, `hydration_logs`, `daily_status`), `local_date` + `timezone` (`src/lib/date.ts`) e migration local validada via `npm run db:migrate:local`.
- [x] Implementada trava pessoal por PIN numérico de 6 dígitos (`/unlock`, `/api/auth/unlock`, `/api/auth/logout`, cookie `HttpOnly` 30 dias assinado via HMAC-SHA256, lockout 15 min após 5 falhas, comparação em tempo constante e `src/middleware.ts` com whitelist PWA).
- [x] Base PWA iOS em `pt-BR` (`manifest.ts`, `layout.tsx`), ícones PNG em `public/icons/` (`192`, `512`, `512-maskable`, `apple-touch-icon`), fonte `Gabarito` self-hosted (`@fontsource-variable/gabarito`), `lucide-react` e tokens da paleta quente no `tailwind.config.ts` e `globals.css`.
- [x] Validados `tsc --noEmit`, suíte `vitest` (`auth.test.ts` + `date.test.ts`), `db:migrate:local` e `npm run build` sem erros.

### Fase 2 — Motor Calórico & Fluxo Texto (Core Diário + Contexto Pessoal)
- [x] Arquitetura multi-usuário interna silenciosa (`migrations/0002_internal_users.sql`, tabela `users` com seed `'owner'`, `user_id` em todas as tabelas e sessão `{ uid, exp }` sem UI de cadastro).
- [x] Motor calórico puro em `src/lib/calories.ts` + suíte de testes (`src/lib/calories.test.ts` — 6 cenários) cobrindo 4 zonas, ciclo segunda–domingo, regra anti-crédito falso, abatimento na Reserva Bônus e trava anti-fome no Piso Mínimo Seguro.
- [x] Camada D1 (`src/lib/db.ts`) e APIs REST autenticadas escopadas por `user_id`:
  - `GET /api/day?date=YYYY-MM-DD`, `POST /api/day/close`
  - `GET / PATCH /api/settings`
  - `POST /api/meals`, `PATCH / DELETE /api/meals/[id]`
  - `POST /api/hydration`, `DELETE /api/hydration/[id]`
  - `GET / POST /api/context`, `PATCH / DELETE /api/context/[id]`
- [x] Tela Inicial mobile-first (referência BitePal, `max-w-[430px]`): strip semanal com bolinhas de status, palco do Compañero, card de Energia 4 zonas + proteína + hidratação rápida (`+250` / `+500 ml` otimista com Desfazer), lista de refeições editáveis e Dock Inferior Fixo (**Foto** e **Escrever**).
- [x] Bottom Sheets nativos: **Escrever** (busca instantânea custo-zero no Banco de Contexto Pessoal + porção/fração + Registro Manual), **Editar Refeição** (fração + gramas + salvar no contexto) e **Metas & Contexto** (edição livre de metas, fechar dia, logout e CRUD do Banco de Contexto).
  - *(Nota: integração da API Gemini para foto e interpretação de texto livre entra na Fase 3; testes de `src/lib/mascot.ts` entram na Fase 4).*

### Fase 3 — Visão Computacional & Frações (Foto + Gemini Structured Outputs)
- [x] Compressão client-side segura para Safari iOS (`src/lib/image-compress.ts` + `image-compress.test.ts`): `<input type="file" accept="image/*" />` sem `capture` fixo, `URL.createObjectURL` com `URL.revokeObjectURL` em `finally`, resize `<= 1024px`, JPEG `q=0.78` e 2º passe automático se `> 350 KB`.
- [x] Motor Gemini Structured Outputs (`src/lib/analyze.ts`, `src/app/api/analyze/route.ts` + `analyze.test.ts`): protegido por `requireSessionUserId`, injeta `CONTEXTO_PESSOAL_USUARIO` do D1, System Prompt espacial brasileiro (`spatial_reasoning` conciso <= 2 frases), schema estrito (`is_food`, `non_food_reason`, `reference_object_detected`, `is_whole_dish`, `suggested_fraction`, `base_grams` + densidades por 100g), suporte a `mode: "photo"` (+ `hint`) e `mode: "text"`, e tratamento humano de erros (503/429/504/502).
- [x] Matemática pura de revisão (`src/lib/meal-math.ts` + `meal-math.test.ts`) e Bottom Sheet unificado (`src/components/sheets/AnalyzeReviewSheet.tsx`):
  - Carregamento tátil com miniatura arredondada da foto, pílula discreta de escala (`reference_object_detected`) e reanálise com dica (`hint`) sem tirar outra foto.
  - Seletor de **Fração da Peça Inteira** (`1/1`, `1/2`, `1/4`, `1/6`, `1/8` + customizada `a/b`) sem drift e **ajuste fino por gramas** sem dupla multiplicação + adição/remoção de itens.
  - Aprendizado limpo no Banco de Contexto Pessoal: salva apenas itens editados manualmente (com toggle pré-marcado *"Lembrar meus ajustes"*) ou favoritados via estrela.
- [x] Fluxo efêmero mantido no MVP (sem bloqueio por upload R2) com `PHOTOS_BUCKET` e `photo_r2_key` já preparados para ativação opcional futura.

### Fase 4 — Alma do Compañero & Polimento iOS Safari
- [x] Máquina de estados determinística (`src/lib/mascot.ts` + `src/lib/mascot.test.ts` — 6 cenários) seguindo a Matriz de Prioridade (1. Reação temporária toque/refeição/água → 2. Estado nutricional `full_reflective`/`bonus_relaxed`/`happy_energetic` → 3. Rituais `morning_coffee`/`siesta`/`night_moon` → 4. `idle`), com `isNightScene` desacoplado da pose, micro-textos raros (`<= 4` palavras) e sorteio anti-repetição das 5 tap reactions.
- [x] Geradas as 7 poses 2D editoriais consistentes em `public/mascot/` (`512x512` WebP 100% transparente sem halo, ancoradas na base central) + contrato documentado em `public/mascot/README.md`.
- [x] `src/components/mascot/Companero.tsx` e `src/components/home/CompaneroApp.tsx` evoluídos para consumir `/mascot/{pose}.webp` com fallback minimalista, cenários CSS por período (manhã quente, tarde limpa, azul-noite suave + lua após 20h), balão de micro-texto temporário e 5 micro-animações CSS orgânicas (`prefers-reduced-motion`).
- [x] Auditoria e polimento final Safari iOS (`100dvh`, `env(safe-area-inset-*)`, 100% dos inputs `>= 16px`, `touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, `overflow-x-hidden`), validados `typecheck`, `test`, `next build` e `opennextjs-cloudflare build`.

### Fase 5 — Coesão de Traço UI/UX + Micro-Vida do Mascote + Toggle de Animações
- [x] Switch **"Animações"** em `SettingsContextSheet.tsx` persistido em `localStorage` (`src/lib/use-animations.ts`), respeitando `prefers-reduced-motion` apenas antes de escolha manual e controlando `data-animations="off"` globalmente.
- [x] Token `--ink: #433228` amostrado diretamente do contorno de `public/mascot/idle.webp`, aplicado em textos principais, bordas (`1.5px`–`2px`), ícones Lucide (`strokeWidth={2.25}`), contorno da barra multi-camadas (`EnergyCard.tsx`), botões táteis ilustrados (`0 3px 0` afundando no toque) e textura de papel ultra-sutil (`2.5%` opacidade) no canvas.
- [x] Palco aberto (`Companero.tsx`) sem caixa fechada (sombra oval sob os pés + halo lunar discreto após 20h) com física *squash & stretch* e micro-elementos vivos no traço `--ink` (vapor da xícara em `morning_coffee`, `zZz` em `siesta`, estrelas piscando em `night_moon` e partículas sutis ao registrar refeição/água), todos condicionados ao toggle de animações.

### Backlog (V2+ — Explicitamente Fora do MVP)
Os itens abaixo **não** devem ser implementados nas Fases 1–4 para manter o MVP enxuto, rápido e sem complexidade prematura:
- [ ] Leitor de código de barras integrado ao Open Food Facts.
- [ ] Tabela TACO local indexada no D1 para lookup offline de ingredientes crus/cozidos.
- [ ] Registro de refeições por áudio (transcrição + parsing).
- [ ] Ajuste calórico adaptativo baseado em tendência de peso na balança (ex.: média móvel semanal).
- [ ] Gráficos e relatórios de longo prazo (mensal/trimestral) e exportação CSV/JSON.
