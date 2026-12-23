# Compañero

Aplicação Next.js com App Router, TypeScript e Tailwind CSS, preparada para Cloudflare Workers com o adaptador OpenNext.

## Desenvolvimento local

```bash
npm install
cp .env.example .dev.vars
npm run dev
```

Preencha `GEMINI_API_KEY` em `.dev.vars` para habilitar a análise. Não versione esse arquivo.

## Preview e deploy no Cloudflare Workers

```bash
npm run preview
npm run deploy
```

O OpenNext gera a aplicação para Cloudflare Workers (não para Cloudflare Pages). O preview executa esse build e inicia o Wrangler localmente; `npm run deploy` publica o Worker. Configure o segredo da API e os bindings no painel Cloudflare ou via Wrangler antes do deploy.

O arquivo `wrangler.toml` contém exemplos comentados para os bindings R2 e D1. Após editar bindings ou variáveis no Wrangler, regenere os tipos com `npm run cf-typegen`.
