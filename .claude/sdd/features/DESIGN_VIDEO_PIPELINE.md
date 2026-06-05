# DESIGN: Pipeline de Produção Automática de Vídeo (BibleFinance Studio AI)

> Arquitetura técnica para transformar um título em um MP4 long-form, orquestrada por máquina de estados de Job, em TypeScript nativo no GCP.

## Metadata

| Attribute | Value |
|-----------|-------|
| **Feature** | VIDEO_PIPELINE |
| **Date** | 2026-06-04 |
| **Author** | design-agent |
| **DEFINE** | [DEFINE_VIDEO_PIPELINE.md](./DEFINE_VIDEO_PIPELINE.md) |
| **Status** | Ready for Build |

---

## Stack Resolvida (questões abertas do DEFINE)

| Questão | Decisão |
|---------|---------|
| Linguagem | **TypeScript em tudo** (Next.js + workers Node + Remotion) |
| Banco | **Cloud SQL PostgreSQL** (Drizzle ORM) |
| Voz | **Gemini TTS / Cloud Text-to-Speech** |
| Legendas | **Timepoints nativos do TTS** → SRT |
| Render compute | **CPU primeiro** (Cloud Run Job); GPU L4 como fallback se exceder 15min |

---

## Architecture Overview

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                          BibleFinance Studio AI (GCP)                      │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│  [Creator] ──título──▶  apps/web (Next.js, Cloud Run)                      │
│                              │  POST /api/jobs  → cria Job + Steps(pending) │
│                              │  GET  /api/jobs/:id (polling de progresso)   │
│                              ▼                                              │
│                        Cloud SQL (Postgres)  ◀── estado do Job/Steps ──┐   │
│                              │ publica 1ª etapa                          │   │
│                              ▼                                           │   │
│                    Pub/Sub topic: pipeline                              │   │
│                              │ push                                      │   │
│                              ▼                                           │   │
│        services/worker (Cloud Run, push handler)  ─────────────────────┘   │
│           dispatch por step → roda handler → grava output → publica próxima │
│             │            │            │             │            │          │
│         analyze     script(Claude)  storyboard   images(Imagen) tts(Gemini) │
│         strategize    audit↺         seo          ▼            ▼            │
│         (Gemini)     (Gemini)      (Gemini)   Cloud Storage (assets)        │
│                                                   ▲                         │
│                              render step ─────────┘                         │
│                                  │ aciona execução                          │
│                                  ▼                                          │
│                services/render (Cloud Run JOB: Remotion + FFmpeg)           │
│                   monta timeline (Ken Burns + legendas) → MP4 → GCS         │
│                                  │ marca step done → finalize               │
│                                  ▼                                          │
│                     Job.status = completed → link de download              │
│                                                                            │
│  Secret Manager: ANTHROPIC_API_KEY, GOOGLE_API_KEY/Vertex creds            │
└──────────────────────────────────────────────────────────────────────────┘
```

### Fluxo de etapas (DAG)

```text
analyze → strategize → script ──▶ audit ──(falha)──┐
                         ▲                           │ regenera
                         └───────────────────────────┘
audit(ok) → seo → storyboard ──┬──▶ images ──┐
                               └──▶ tts ──────┤ (images ∥ tts em paralelo)
                                              ▼
                                          captions → render → finalize
```

> `images` e `tts` rodam em paralelo (não dependem entre si). `captions` depende de `tts` (timepoints). `render` depende de `images`+`captions`+`tts`.

---

## Components

| Component | Purpose | Technology |
|-----------|---------|------------|
| `apps/web` | Dashboard + API (criar Job, polling de status, download) | Next.js (App Router), Cloud Run |
| `services/worker` | Push handler do Pub/Sub; executa cada step do pipeline | Node + Hono/Express, Cloud Run |
| `services/render` | Render do MP4 (timeline, Ken Burns, legendas, encode) | Remotion + FFmpeg, Cloud Run **Job** |
| `packages/core` | Máquina de estados, definição/ordem de steps, tipos do Job | TypeScript (compartilhado) |
| `packages/db` | Schema + client do Postgres | Drizzle ORM |
| `packages/agents` | Agentes LLM: analyze, strategize, script, audit, seo, storyboard | Anthropic SDK + Google GenAI SDK |
| `packages/media` | Imagen (imagens), Gemini TTS (voz), builder de SRT | Google GenAI / Vertex SDK |
| `packages/storage` | Upload/download/signed URLs do GCS | `@google-cloud/storage` |
| `packages/prompts` | Prompt Mestre, `STYLE_SUFFIX`, mapa idioma→tradição | TypeScript constants |
| `infra/` | Terraform: Cloud Run x2, Job, Pub/Sub, Cloud SQL, GCS, Secret Manager | Terraform |

---

## Key Decisions

### Decision 1: Orquestração por máquina de estados com workers idempotentes (coreografia + ordem central)

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-04 |

**Context:** O pipeline tem 11 etapas, algumas caras e demoradas; precisa de retry/resume por etapa sem reprocessar o que já foi feito (AT-003, AT-010).

**Choice:** Cada Job tem linhas em `job_steps` (uma por etapa). Um worker recebe `{jobId, step}` via Pub/Sub push, verifica se o step já está `done` (idempotência → ack e ignora), executa, persiste `output_json` + custo, e publica a(s) próxima(s) etapa(s) segundo a ordem central definida em `packages/core`. Retry = redelivery do Pub/Sub + checagem de status.

**Rationale:** Estado persistido habilita o painel de progresso e o resume; coreografia evita um orquestrador central como ponto único de falha; ordem central num único arquivo evita lógica de transição espalhada.

**Alternatives Rejected:**
1. Workflow síncrono numa request — rejeitado: render long-form excede timeouts e bloqueia.
2. Cloud Workflows / Step Functions gerenciado — rejeitado para v1: acopla a um produto a mais; a máquina em tabela é simples e transparente.
3. Orquestrador central único — rejeitado: ponto único de falha e gargalo.

**Consequences:**
- (+) Retry/resume granular; observabilidade natural via tabela.
- (−) Transições no código (não declarativas); exige cuidado com idempotência em cada handler.

### Decision 2: Render como Cloud Run **Job** (não service)

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-04 |

**Context:** Render de 12–15min com Remotion+FFmpeg é a etapa mais pesada; não cabe num push handler curto.

**Choice:** Etapa `render` aciona uma **execução de Cloud Run Job** (`services/render`) via API, passando `jobId`. O Job baixa assets do GCS, renderiza, sobe o MP4, atualiza `job_steps.render = done` e publica `finalize`.

**Rationale:** Cloud Run Jobs não têm timeout de request, escalam CPU/memória por execução e suportam GPU se necessário. Isola o ambiente Node/Chromium do Remotion.

**Alternatives Rejected:**
1. Render dentro do worker (service) — rejeitado: risco de timeout e contenção de recursos.
2. Transcoder API do GCP — rejeitado: converte vídeo pronto, não cria timeline do zero.

**Consequences:**
- (+) Render robusto e isolado; caminho claro p/ GPU.
- (−) Latência de cold start da execução do Job; orquestração do "Job dentro do pipeline".

### Decision 3: Split de conteúdo Claude × Gemini preservando o Prompt Mestre

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-04 |

**Context:** O Prompt Mestre define 4 seções (roteiro, thumbnail, SEO, tags) num bloco único, mas a estratégia multi-LLM quer Claude no roteiro e Gemini no resto.

**Choice:** **Claude** gera a Seção 1 (roteiro 6 blocos, 1.800–2.200 palavras) com as regras do Prompt Mestre. **Gemini** gera Seções 2–4 (thumbnail prompt, descrição SEO, 20 tags) e o **storyboard**. Saída sempre **JSON estruturado** (RF0).

**Rationale:** Aproveita a força narrativa do Claude e a integração/custo do Gemini; mantém todas as regras editoriais do Prompt Mestre, só separadas por responsabilidade.

**Alternatives Rejected:**
1. Prompt Mestre inteiro num só modelo — rejeitado: perde a vantagem do split.
2. Claude em tudo — rejeitado: custo e menor integração com a stack Google.

**Consequences:**
- (+) Qualidade de roteiro + custo controlado.
- (−) Duas integrações de LLM; contrato JSON entre etapas precisa ser firme.

### Decision 4: Memória anti-repetição em tabela `channel_memory`

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-04 |

**Context:** Regra "proibido repetir padrões" (RF14, AT-005) exige não repetir versículos/personagens/CTAs/intros entre vídeos do canal.

**Choice:** Antes de gerar roteiro, ler `channel_memory` (por `channel_id`, default `"default"` na v1) e injetar como **restrição negativa** no prompt. Após o `audit` aprovar, extrair e gravar os elementos usados (versículo, personagem, CTA, frase de intro).

**Rationale:** Estado entre gerações é a única forma de cumprir a regra; tabela relacional permite consultar/filtrar facilmente.

**Alternatives Rejected:**
1. Sem memória (confiar no "varie") — rejeitado: viola a regra em escala.
2. Embeddings/similaridade — adiado: overkill para v1; lista negativa basta.

**Consequences:**
- (+) Originalidade verificável; base p/ evoluir a similaridade depois.
- (−) Precisa extrair elementos de forma confiável (campo estruturado na saída do roteiro).

### Decision 5: `STYLE_SUFFIX` fixo para consistência visual; seed por Job para personagem

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-04 |

**Context:** Cenas precisam de estilo consistente (AT-006); personagem (ex.: Salomão) deve variar pouco entre cenas (risco A-005).

**Choice:** Todo `visual_prompt` de cena = `[descrição da cena] + STYLE_SUFFIX` (constante de `packages/prompts`). Usar **seed estável por Job** no Imagen e incluir uma descrição de personagem canônica (derivada no storyboard) repetida em cada cena daquele personagem.

**Rationale:** Sufixo fixo garante paleta/estilo; seed + descrição canônica reduz deriva de personagem dentro do mesmo vídeo.

**Alternatives Rejected:**
1. Prompt livre por cena — rejeitado: estilo inconsistente.
2. Veo / modelo com referência de personagem — adiado (fora de escopo v1, custo).

**Consequences:**
- (+) Coesão visual sem custo extra.
- (−) Consistência de rosto é "melhor-esforço"; validar em A-005.

---

## Data Model (Drizzle / Postgres)

```text
jobs(id, channel_id, title, language, format='long', status,
     cost_cents, error, created_at, updated_at)
   status: queued | running | needs_attention | completed | failed

job_steps(id, job_id, step, status, attempts, input_json, output_json,
          cost_cents, error, started_at, finished_at)
   step:   analyze|strategize|script|audit|seo|storyboard|images|tts|captions|render|finalize
   status: pending|running|done|failed|skipped

scenes(id, job_id, index, narration, visual_prompt, character,
       duration_ms, image_asset_id)

assets(id, job_id, kind, scene_index, gcs_uri, meta_json, created_at)
   kind: script|thumbnail_prompt|seo|audio|image|caption|video

channel_memory(id, channel_id, kind, value, job_id, created_at)
   kind: verse|character|cta|intro_phrase
```

---

## File Manifest

| # | File | Action | Purpose | Agent | Deps |
|---|------|--------|---------|-------|------|
| 1 | `package.json`, `pnpm-workspace.yaml`, `turbo.json` | Create | Monorepo TS (pnpm + Turborepo) | @typescript-reviewer | None |
| 2 | `packages/core/src/steps.ts` | Create | Enum de steps + ordem/DAG + `nextSteps()` | @genai-architect | 1 |
| 3 | `packages/core/src/types.ts` | Create | Tipos Job/Step/Scene/contratos JSON | @typescript-reviewer | 1 |
| 4 | `packages/db/src/schema.ts` | Create | Schema Drizzle (jobs, job_steps, scenes, assets, channel_memory) | @database-reviewer | 1 |
| 5 | `packages/db/src/client.ts` | Create | Conexão Cloud SQL (socket/IAM) | @database-reviewer | 4 |
| 6 | `packages/prompts/src/master.ts` | Create | Prompt Mestre (roteiro/seo/thumbnail/tags) | @ai-prompt-specialist | 1 |
| 7 | `packages/prompts/src/style.ts` | Create | `STYLE_SUFFIX` + fórmula de cena | @ai-prompt-specialist | 1 |
| 8 | `packages/prompts/src/language.ts` | Create | Mapa idioma→tradição (Bíblia/Alcorão) | @ai-prompt-specialist | 1 |
| 9 | `packages/agents/src/analyze.ts` | Create | Idioma/nicho/persona/keyword (Gemini Flash) | @genai-architect | 3,6,8 |
| 10 | `packages/agents/src/strategize.ts` | Create | Briefing estratégico (Gemini Pro) | @genai-architect | 3 |
| 11 | `packages/agents/src/script.ts` | Create | Roteiro 6 blocos (Claude) + anti-repetição | @ai-prompt-specialist | 3,6 |
| 12 | `packages/agents/src/audit.ts` | Create | Contagem de palavras + originalidade + inegociáveis | @genai-architect | 3 |
| 13 | `packages/agents/src/seo.ts` | Create | Descrição + 20 tags + thumbnail prompt (Gemini) | @genai-architect | 3,6 |
| 14 | `packages/agents/src/storyboard.ts` | Create | Roteiro → cenas (narração, visual_prompt, duração est.) | @genai-architect | 3,7 |
| 15 | `packages/media/src/imagen.ts` | Create | Imagem por cena (Imagen, seed, STYLE_SUFFIX, 16:9) | @ai-data-engineer-gcp | 3,7 |
| 16 | `packages/media/src/tts.ts` | Create | Narração (Gemini TTS) + timepoints | @ai-data-engineer-gcp | 3 |
| 17 | `packages/media/src/captions.ts` | Create | Timepoints → SRT | @typescript-reviewer | 16 |
| 18 | `packages/storage/src/gcs.ts` | Create | Upload/download/signed URL | @ai-data-engineer-gcp | 1 |
| 19 | `services/worker/src/index.ts` | Create | Push handler Pub/Sub + dispatch por step | @genai-architect | 2-18 |
| 20 | `services/worker/src/handlers/*.ts` | Create | Um handler por step (chama agents/media) | @genai-architect | 9-18 |
| 21 | `services/worker/src/advance.ts` | Create | Persiste resultado + publica próxima(s) etapa(s) | @genai-architect | 2,4 |
| 22 | `services/render/src/job.ts` | Create | Entry do Cloud Run Job: baixa assets → renderiza → sobe MP4 | @typescript-reviewer | 4,18,23 |
| 23 | `remotion/src/Root.tsx`, `remotion/src/Video.tsx` | Create | Composições: Ken Burns + legendas animadas | @typescript-reviewer | 1 |
| 24 | `apps/web/app/page.tsx` + `api/jobs/route.ts` + `api/jobs/[id]/route.ts` | Create | Form de título, criar Job, polling, download | @typescript-reviewer | 3,4,18 |
| 25 | `packages/core/src/cost.ts` | Create | Contabilização de custo por step/Job (teto ~US$2) | @typescript-reviewer | 3 |
| 26 | `infra/main.tf` (+ módulos) | Create | Cloud Run x2, Job, Pub/Sub, Cloud SQL, GCS, Secret Manager | @ci-cd-specialist | None |
| 27 | `services/worker/Dockerfile`, `services/render/Dockerfile` | Create | Imagens (render inclui FFmpeg + Chromium) | @ci-cd-specialist | 19,22 |
| 28 | `packages/**/__tests__/*.test.ts` | Create | Unit: steps/DAG, audit (word count), captions, cost | @typescript-reviewer | vários |

**Total Files:** ~28 (vários agrupados por pasta)

---

## Agent Assignment Rationale

| Agent | Files | Why |
|-------|-------|-----|
| @genai-architect | 2, 9-14, 19-21 | Orquestração multiagente, máquina de estados, contratos LLM |
| @ai-prompt-specialist | 6-8, 11 | Prompt Mestre, STYLE_SUFFIX, mapa de idioma, roteiro Claude |
| @ai-data-engineer-gcp | 15, 16, 18 | Imagen/Gemini TTS/GCS no GCP |
| @typescript-reviewer | 1, 3, 17, 22-25, 28 | Tipos, Remotion, web, captions, testes TS |
| @database-reviewer | 4, 5 | Schema Postgres, conexão Cloud SQL |
| @ci-cd-specialist | 26, 27 | Terraform, Dockerfiles, deploy GCP |

---

## Code Patterns

### Pattern 1: Steps + ordem central (DAG)

```typescript
// packages/core/src/steps.ts
export const STEPS = [
  'analyze','strategize','script','audit','seo','storyboard',
  'images','tts','captions','render','finalize',
] as const;
export type Step = typeof STEPS[number];

// Próxima(s) etapa(s) a publicar quando `step` conclui.
export function nextSteps(step: Step, ctx: { auditPassed?: boolean }): Step[] {
  switch (step) {
    case 'analyze':    return ['strategize'];
    case 'strategize': return ['script'];
    case 'script':     return ['audit'];
    case 'audit':      return ctx.auditPassed ? ['seo'] : ['script']; // loop de regeneração
    case 'seo':        return ['storyboard'];
    case 'storyboard': return ['images','tts'];        // paralelo
    case 'images':     return ['render?'] as Step[];   // join → ver canRender()
    case 'tts':        return ['captions'];
    case 'captions':   return ['render?'] as Step[];
    case 'render':     return ['finalize'];
    default:           return [];
  }
}
// Join: render só dispara quando images, tts e captions estão `done`.
```

### Pattern 2: Worker idempotente + advance

```typescript
// services/worker/src/index.ts (push handler)
export async function handle(msg: { jobId: string; step: Step }) {
  const row = await db.getStep(msg.jobId, msg.step);
  if (row.status === 'done') return ack();          // idempotência (AT-003)
  await db.setStep(msg.jobId, msg.step, 'running');
  try {
    const out = await HANDLERS[msg.step](msg.jobId); // chama agent/media
    await db.setStep(msg.jobId, msg.step, 'done', { output: out, costCents: out.costCents });
    await advance(msg.jobId, msg.step, out);          // publica próximas (join-aware)
  } catch (e) {
    await db.bumpAttempt(msg.jobId, msg.step, e);
    throw e;                                           // nack → Pub/Sub redelivery (retry)
  }
}
```

### Pattern 3: Roteiro com Claude + anti-repetição (saída estruturada)

```typescript
// packages/agents/src/script.ts  (usa skill claude-api: prompt caching no system)
const used = await db.channelMemory(channelId); // verses/characters/ctas/intros já usados
const res = await anthropic.messages.create({
  model: 'claude-sonnet-4-6',
  max_tokens: 8000,
  system: [{ type: 'text', text: MASTER_SCRIPT_PROMPT, cache_control: { type: 'ephemeral' } }],
  messages: [{ role: 'user', content: buildScriptUserMsg({ title, language, used }) }],
});
// Pede JSON: { script, wordCount, blocks[], usedVerse, usedCharacter, usedCTA, usedIntro }
```

### Pattern 4: Imagem por cena (Imagen + STYLE_SUFFIX + seed)

```typescript
// packages/media/src/imagen.ts
const prompt = `${scene.visualPrompt}, ${scene.character ?? ''}, ${STYLE_SUFFIX}`;
const img = await genai.images.generate({
  model: 'imagen-3.0',
  prompt, aspectRatio: '16:9', seed: jobSeed,        // seed estável por Job (Decision 5)
  negativePrompt: 'photorealistic, photo, text artifacts',
});
await gcs.put(`jobs/${jobId}/images/${scene.index}.png`, img.bytes);
```

### Pattern 5: Remotion — Ken Burns + legenda

```tsx
// remotion/src/Video.tsx
export const Scene: React.FC<{img: string; from: number; dur: number; srt: Cue[]}> = ({img, dur}) => {
  const f = useCurrentFrame();
  const scale = interpolate(f, [0, dur], [1, 1.12]); // Ken Burns
  return (
    <AbsoluteFill>
      <Img src={img} style={{ transform: `scale(${scale})`, objectFit: 'cover' }} />
      <CaptionOverlay /> {/* legenda sincronizada por timepoint */}
    </AbsoluteFill>
  );
};
```

### Pattern 6: Config

```yaml
# config (env + Secret Manager)
LANG_DEFAULT_CHANNEL: "default"
SCRIPT_MIN_WORDS: 1800
SCRIPT_MAX_WORDS: 2200
SCENE_SECONDS_MIN: 10
SCENE_SECONDS_MAX: 15
COST_CEILING_CENTS: 200          # ~US$2/vídeo
VIDEO_W: 1920
VIDEO_H: 1080
VIDEO_FPS: 30
TTS_PROVIDER: "gemini"           # plugável: gemini|elevenlabs (futuro)
RENDER_USE_GPU: false            # fallback p/ true se exceder SLA
```

---

## Integration Points

| External System | Integration | Auth |
|-----------------|-------------|------|
| Anthropic (Claude) | SDK `@anthropic-ai/sdk` (roteiro) | `ANTHROPIC_API_KEY` (Secret Manager) |
| Google Gemini / Vertex | `@google/genai` (analyze, strategize, seo, storyboard, TTS) | API key / ADC (Secret Manager / service account) |
| Imagen | Vertex/GenAI images | service account |
| Cloud Storage | `@google-cloud/storage` | service account (Workload Identity) |
| Pub/Sub | push subscription → worker | OIDC token (push auth) |
| Cloud SQL | Drizzle + connector (socket/IAM) | IAM / Cloud SQL Auth Proxy |
| Cloud Run Job (render) | Admin API `run.jobs.run` | service account |

---

## Data Flow

```text
1. POST /api/jobs {title} → cria jobs + job_steps(pending) → publica {jobId,'analyze'}
   ▼
2. worker: analyze → strategize → script(Claude) → audit
   (audit valida 1800–2200 palavras + originalidade + inegociáveis; falha → re-script)
   ▼
3. audit ok → seo (Gemini) → storyboard (cenas + visual_prompts)
   ▼
4. fan-out: images(Imagen, N cenas)  ∥  tts(Gemini → audio + timepoints) → captions(SRT)
   ▼
5. join (images+tts+captions done) → render: aciona Cloud Run Job
      Remotion monta (Ken Burns + legendas) → FFmpeg encode 1080p/30/H264/AAC → GCS
   ▼
6. finalize: Job.status=completed; web mostra link de download (signed URL)
```

---

## Error Handling

| Error | Strategy | Retry? |
|-------|----------|--------|
| LLM/Imagen/TTS transitório (5xx/timeout) | nack → Pub/Sub redelivery; `attempts++` | Sim (máx 3) |
| Roteiro fora de 1800–2200 | `audit` re-publica `script` com feedback | Sim (máx 2, AT-002) |
| Falha em 1 cena (imagem) | Retry só daquela cena; demais intactas | Sim (AT-003) |
| Conteúdo viola inegociáveis | `audit` re-publica `script` com correção | Sim |
| Render timeout (CPU) | Job marca falha; resume só do `render`; flag GPU | Sim (AT-010) |
| Custo > teto durante execução | `Job.status=needs_attention` + alerta (não falha mudo) | Não (AT-009) |
| Esgotou retries | `step=failed`, `Job=failed`, erro persistido | Não |

---

## Testing Strategy

| Test Type | Scope | Files | Tools | Goal |
|-----------|-------|-------|-------|------|
| Unit | `nextSteps()`/DAG, join, audit (word count), captions (timepoints→SRT), cost | `packages/**/__tests__` | Vitest | 80% |
| Integration | worker handler idempotente (step done → skip), advance/publish | `services/worker/__tests__` | Vitest + Pub/Sub emulator + Postgres testcontainer | caminhos-chave |
| E2E | título → MP4 (1 vídeo real, custo/tempo medidos) | manual / script | Cloud Run staging | happy path (AT-001) |

---

## Security Considerations

- Chaves (Anthropic/Google) só em **Secret Manager**; nunca no repo (RNF5).
- Pub/Sub push autenticado por **OIDC**; worker valida o token.
- Cloud Storage privado; download via **signed URL** com expiração.
- Service accounts com **least privilege** (Workload Identity); render só lê assets do próprio Job.
- Validar/limitar o input `title` (tamanho, injection no prompt).

---

## Observability

| Aspect | Implementation |
|--------|----------------|
| Logging | Structured JSON (Cloud Logging), com `jobId`/`step` em todo log |
| Metrics | Custo por step/Job, duração por step, taxa de retry, turnaround total |
| Tracing | `jobId` como correlação; spans por step (futuro: OpenTelemetry) |
| Dashboard | Painel web já expõe progresso por step; custo agregado por Job |

---

## Validação antecipada (premissas críticas do DEFINE)

> Antes do build completo, um **spike** valida as premissas que decidem viabilidade:

| Premissa | Spike |
|----------|-------|
| A-001 (qualidade Imagen) | Gerar 5 cenas com STYLE_SUFFIX e avaliar coesão |
| A-003 (tempo de render) | Renderizar 1 vídeo de ~13min em CPU e medir vs 15min |
| A-004 (custo ≤US$2) | Medir custo real de 1 vídeo completo (LLMs+Imagen+TTS) |

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-04 | design-agent | Versão inicial; stack TS/Postgres/Gemini TTS; máquina de estados; render como Cloud Run Job |

---

## Next Step

**Ready for:** `/build .claude/sdd/features/DESIGN_VIDEO_PIPELINE.md`

> Recomendação: começar pelo **spike de validação** (A-001/A-003/A-004) e pelo esqueleto `packages/core` + `packages/db` antes dos workers.
