# Compañero

PWA mobile-first (otimizado para Safari iOS) de acompanhamento nutricional e calórico em **pt-BR**, construído com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Cloudflare Workers (`@opennextjs/cloudflare`)**, **Cloudflare D1** e **Google Gemini**.

Consulte a documentação mestra de produto e arquitetura em [`docs/COMPANERO_MASTER.md`](./docs/COMPANERO_MASTER.md).

## Desenvolvimento local

```bash
npm install
cp .env.example .dev.vars
npm run db:migrate:local
npm run dev
```

- Preencha `GEMINI_API_KEY` em `.dev.vars` (nunca versione esse arquivo).
- Em desenvolvimento local (`NODE_ENV=development`), se `APP_PIN_HASH` e `SESSION_SECRET` não estiverem definidos, a trava por PIN fica desabilitada para agilizar os testes. Para testar o fluxo de desbloqueio localmente, preencha ambos em `.dev.vars`:

```bash
# Exemplo: gerar hash SHA-256 de um PIN de 6 dígitos
printf '%s' '123456' | sha256sum | awk '{print $1}'

# Gerar segredo de sessão (32 bytes hex)
openssl rand -hex 32
```

## Banco de dados (Cloudflare D1)

O arquivo `wrangler.toml` vem com um `database_id` placeholder para rodar 100% localmente via Miniflare/Wrangler.

Para provisionar o banco real na sua conta Cloudflare antes do primeiro deploy:

```bash
npx wrangler d1 create companero
```

Copie o `database_id` retornado para `wrangler.toml` e aplique as migrations remotamente:

```bash
npm run db:migrate:remote
```

## Preview, testes e deploy no Cloudflare Workers

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

Antes de publicar em produção (`npm run deploy`), configure os segredos no Worker:

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put APP_PIN_HASH
npx wrangler secret put SESSION_SECRET
npm run deploy
```

Após alterar bindings no `wrangler.toml`, regenere os tipos com `npm run cf-typegen`.

## Provisionamento interno de usuários (sem UI de cadastro)

Todos os dados são isolados por `user_id` no D1. O usuário padrão `'owner'` entra via `APP_PIN_HASH` (ou `APP_PASSCODE_HASH`). Para criar um segundo usuário isolado no futuro usando apenas SQL no D1 (o mesmo teclado de PIN de 6 dígitos em `/unlock` reconhece automaticamente):

```bash
PIN_HASH=$(printf '%s' '654321' | sha256sum | awk '{print $1}')
npx wrangler d1 execute companero --remote --command \
  "INSERT INTO users (id, display_name, pin_hash, is_active) VALUES ('partner', 'Nome', '${PIN_HASH}', 1);"
```

