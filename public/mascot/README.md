# Assets do Mascote — Compañero (`public/mascot/`)

Contrato de arquivos consumidos automaticamente por [`src/components/mascot/Companero.tsx`](../../src/components/mascot/Companero.tsx) (via `MASCOT_POSE_FILES` em `src/lib/mascot.ts`).

Para substituir manualmente qualquer ilustração no futuro **sem alterar código**, basta sobrescrever o arquivo correspondente respeitando este contrato:

## Especificações Obrigatórias
- **Formato:** `.webp` com canal alfa (fundo **100% transparente**, sem halo ou sombra no chão).
- **Dimensões:** `512 × 512 px` (1:1).
- **Escala e Ancoragem:** Personagem centralizado horizontalmente (`x = 256 px`), ocupando ~74%–80% da altura e ancorado na base inferior com ~24 px de margem inferior (evita "pulos" ao trocar de pose).
- **Direção Visual:** Ilustração 2D editorial/indie minimalista, traço marrom-café escuro (`#3B2E26`), pelagem cinza-taupe quente, barriga creme e lenço terracota (`#C86446`) no pescoço.

## Catálogo das 7 Poses

| Arquivo | Estado / Pose | Quando aparece |
| :--- | :--- | :--- |
| `idle.webp` | `idle` | Estado base calmo (camada 4) |
| `morning_coffee.webp` | `morning_coffee` | Manhã (`05:00–10:59`) sem refeições registradas |
| `siesta.webp` | `siesta` | Pós-almoço (`13:00–15:59`) com almoço registrado entre `11:00–15:59` |
| `night_moon.webp` | `night_moon` | Noite (`20:00–04:59`) — a lua é desenhada pelo cenário CSS |
| `happy_energetic.webp` | `happy_energetic` | Dentro da meta / batendo proteína (`>= 85%`) ou reação de registro |
| `bonus_relaxed.webp` | `bonus_relaxed` | Usando a Reserva Bônus acumulada (Zona 3) |
| `full_reflective.webp` | `full_reflective` | Excedente semanal (Zona 4) — expressão serena, sem julgamento |
