# BibleFinance Studio AI

> Agent App (SaaS) de produção automática de vídeos no nicho de finanças com sabedoria bíblica. O usuário informa apenas o **título do vídeo** e o app entrega o pacote completo: roteiro longo (1.800–2.200 palavras), descrição SEO, tags, prompt de thumbnail, storyboard por cena, narração, imagens, cenas em vídeo e o **MP4 final renderizado** com áudio, legendas e efeitos sincronizados — pronto para download e publicação no YouTube. Público-alvo: iniciantes em finanças, 25–50 anos. Status atual: **concepção / especificação** (ainda sem código).

---

## Stack

> Stack planejada (definida em `context.md`) — nenhuma dependência instalada ainda.

- **Frontend:** Next.js (Cloud Run ou Firebase Hosting)
- **Backend / API:** FastAPI ou Next.js API Routes (Cloud Run)
- **Orquestração multiagente:** LangGraph (ou CrewAI)
- **LLM roteiro:** Claude (Sonnet) — narrativa longa
- **LLM estratégia/SEO/storyboard:** Gemini 2.5 Pro / Flash (Vertex AI)
- **Voz / TTS:** Gemini TTS (Cloud Text-to-Speech) — alternativa: ElevenLabs / OpenAI TTS
- **Imagens:** Imagen (Vertex AI) — alternativa: Flux / DALL·E
- **Cenas em vídeo:** Veo 3.1 (Gemini API / Vertex AI)
- **Legendas:** Whisper (timestamps → SRT)
- **Renderização:** Remotion (timeline/efeitos) + FFmpeg (export final) em Cloud Run Jobs
- **Storage:** Google Cloud Storage
- **Banco:** Cloud SQL PostgreSQL (ou Firestore / Supabase)
- **Fila:** Pub/Sub ou Cloud Tasks
- **Deploy:** Google Cloud Run + Cloud Run Jobs

## Estrutura

```
Criadorvideo/
├── context.md      # Especificação do produto (export de conversa) — fonte da verdade atual
├── CLAUDE.md       # Este arquivo
└── .claude/        # Hooks e settings do agentcode
```

> Estrutura de projeto proposta (a ser criada — ver `context.md` linhas 664–687 e serviços GCP):
>
> ```
> biblefinance-web          # Interface do usuário (Next.js)
> biblefinance-api          # Recebe título, orquestra agentes
> biblefinance-script-agent # Roteiro, descrição, tags, thumbnail prompt
> biblefinance-media-agent  # Voz (TTS), imagens (Imagen), vídeos (Veo)
> biblefinance-render-job   # Renderiza MP4 final (Remotion + FFmpeg)
> biblefinance-storage      # Áudio, imagens, vídeos, resultado final
> ```

## Arquivos-chave

| Arquivo | Função |
|---------|--------|
| `context.md` | Especificação completa do produto: identidade do creator, mapa de direção, arquitetura dos 10 agentes, fluxo ponta-a-ponta, stack GCP, prompt mestre de geração de conteúdo |

## Pipeline de agentes (planejado)

| # | Agente | Responsabilidade |
|---|--------|------------------|
| 1 | Analisador de Título | Detecta idioma, nicho, persona, tema, keyword principal |
| 2 | Estrategista YouTube | Ângulo único, dor, gatilho de retenção, CTA, promessa |
| 3 | Roteirista (Claude) | Roteiro de 6 blocos, 1.800–2.200 palavras |
| 4 | Auditor de Originalidade | Detecta repetição de frases/CTAs/histórias/versículos e regenera |
| 5 | Thumbnail AI | Prompt Midjourney/Imagen + overlay + variações A/B |
| 6 | SEO Master | Descrição, tags, keywords, hashtags (CTR/RPM) |
| 7 | Storyboard | Divide roteiro em cenas (narração, visual prompt, transição) |
| 8 | Gerador de Imagens | Imagem por cena (Imagen/Flux) |
| 9 | Gerador de Voz | Narração + timestamps (Gemini TTS) |
| 10 | Editor/Renderizador | Sincroniza áudio, legendas, efeitos → MP4 (Remotion + FFmpeg) |

## Convenções

- **Linter:** não configurado
- **Formatter:** não configurado
- **Testes:** não configurado
- **Idioma do conteúdo gerado:** detectado a partir do título (apenas o prompt da thumbnail em inglês)
- **Inegociáveis editoriais:** sem promessas de enriquecimento rápido, sensacionalismo, manipulação emocional ou recomendações sem fundamento (ver `context.md` linhas 156–160)

## Como rodar

> Ainda não há código. Próximo passo: inicializar o projeto.
>
> Ponto de partida recomendado (MVP 1 — apenas geração de texto):
>
> ```bash
> # MVP 1: Título → roteiro + SEO + tags + thumbnail prompt + storyboard
> # 1. Criar app Next.js + API /generate-video-package
> # 2. Inserir prompt mestre (context.md linhas 283–312)
> # 3. Integrar Claude (roteiro) + Gemini (estratégia/SEO/storyboard)
> ```

---

## Agentes recomendados (agentcode)

> Projeto em fase de especificação + stack GCP/GenAI. Priorize planejamento e arquitetura antes de codar.

| Agente | Quando usar |
|--------|-------------|
| `@brainstorm-agent` | Explorar e refinar escopo do MVP antes de definir requisitos |
| `@the-planner` | Roadmap de fases (MVP 1 → voz/imagem → Veo/render) |
| `@design-agent` | Especificação técnica da arquitetura multiagente e dos serviços Cloud Run |
| `@genai-architect` | Desenho da orquestração multi-LLM (Claude + Gemini), state machine, guardrails |
| `@ai-prompt-specialist` | Otimizar o prompt mestre de roteiro e os prompts de cada agente |
| `@ai-data-engineer-gcp` | Cloud Run, Pub/Sub, Cloud Storage, Vertex AI, pipeline serverless |
| `@gcp-data-architect` | Arquitetura GCP (Cloud Run Jobs de render, Cloud SQL, filas) |
| `@python-developer` / `@python-reviewer` | Quando o backend FastAPI/agentes em Python forem implementados |
| `@typescript-reviewer` | Quando o frontend Next.js / Remotion for implementado |
| `@code-reviewer` / `@security-reviewer` | Revisão de todo código novo (chaves de API, uploads, storage) |

## Comandos úteis

| Comando | Quando usar |
|---------|-------------|
| `/brainstorm` | Refinar a ideia e travar o escopo do MVP |
| `/define` | Capturar requisitos do MVP 1 |
| `/design` | Criar a arquitetura técnica e o contrato dos agentes |
| `/workflow` | Orquestrar a construção multiagente |
| `/status` | Acompanhar o progresso do projeto |

---

_Gerado por `/start` em 2026-06-04._
