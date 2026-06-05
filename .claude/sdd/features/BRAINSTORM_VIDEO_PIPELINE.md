# BRAINSTORM — Pipeline de Produção Automática de Vídeo (BibleFinance Studio AI)

**Feature:** VIDEO_PIPELINE
**Fase:** 0 — Brainstorm
**Data:** 2026-06-04
**Status:** ✅ Concluído — pronto para `/define`
**Fonte:** `context.md` (especificação do produto) + diálogo de exploração

---

## 1. Problema / Oportunidade

Criar um **Agent App (SaaS)** que recebe apenas o **título de um vídeo** e produz, de forma automática e end-to-end, um **vídeo long-form (12–15 min) pronto para download em MP4**, no nicho de finanças com sabedoria bíblica (canal "dark"/faceless). O usuário não deve montar nada manualmente: roteiro, SEO, thumbnail, narração, imagens, legendas, efeitos e render saem do pipeline.

**Dor central:** produzir vídeos long-form de qualidade exige horas de roteiro, narração, busca de imagens e edição. O app colapsa isso em "digitar título → baixar MP4".

**Público:** iniciantes em finanças, 25–50 anos (consumidores do conteúdo). Operador do app: o creator.

---

## 2. Visão de Longo Prazo (do `context.md`)

Pipeline completo de 10 agentes, multi-LLM, nativo GCP:

```
Título → Analisador → Estrategista → Roteirista(Claude) → Auditor de Originalidade →
SEO → Storyboard → Imagens(Imagen) → Voz(Gemini TTS) → Editor/Render(Remotion+FFmpeg) → MP4
```

**Inegociáveis editoriais** (do mapa de direção do creator):
- Sem promessas de enriquecimento rápido
- Sem sensacionalismo
- Sem manipulação emocional
- Sem recomendações sem fundamento
- Clareza e responsabilidade financeira acima de viralização

---

## 3. Decisões desta Sessão

| Tema | Decisão | Observação |
|------|---------|------------|
| **Meta** | Pipeline completo até o MP4 | Confirmado pelo usuário |
| **Recorte v1** | **Fatia vertical fina**: 1 vídeo, do título ao MP4, integração mais simples de cada etapa | Provar as 10 etapas conectadas com risco mínimo |
| **Formato 1º vídeo** | **Long-form 12–15 min** (1920×1080) | Roteiro 1.800–2.200 palavras |
| **Estratégia visual** | **Imagen (1 img/cena) + Ken Burns/zoom/parallax via Remotion** | Veo adiado por custo (clipes de ~8s → 100+ gerações num long-form) |
| **Execução** | **Web app (Next.js) + fila assíncrona (Pub/Sub)** + máquina de estados de Job | Render leva minutos; não pode ser síncrono |
| **Infra** | GCP nativo (Cloud Run + Cloud Run Jobs + Cloud Storage + Cloud SQL + Pub/Sub) | Conforme spec |
| **LLMs** | Claude (Sonnet) = roteiro/storytelling; Gemini Pro/Flash = estratégia, SEO, storyboard, análise | Multi-LLM |
| **Voz** | Gemini TTS (Cloud Text-to-Speech) | Alternativa: ElevenLabs |
| **Legendas** | Whisper → timestamps → SRT | Sincronização com narração |

---

## 4. Abordagem Selecionada ⭐

### Fatia vertical primeiro, num monorepo GCP, orquestrada por máquina de estados de Job

Construir o pipeline inteiro para **1 vídeo long-form**, com a integração mais simples de cada etapa, controlado por uma **máquina de estados de Job** persistida no banco. Cada etapa é um **worker idempotente** acionado por Pub/Sub que atualiza o status do Job. O painel Next.js faz polling do status e exibe o link de download no fim.

```
Job(status) → analyze → strategize → script(Claude) → audit →
seo → storyboard → images(Imagen) → tts(Gemini) → captions(Whisper) →
render(Remotion+FFmpeg em Cloud Run Job) → MP4 no Cloud Storage → download
```

**Por que esta abordagem:**
- Prova as 10 etapas conectadas end-to-end com risco mínimo
- Máquina de estados dá **retry/resume por etapa** — essencial num fluxo longo e caro (uma falha no render não recomeça do roteiro)
- Workers idempotentes evoluem isolados sem quebrar o pipeline
- Status persistido habilita o painel de progresso (✓ roteiro, ✓ voz, ✓ render...)

**Alternativa rejeitada:** construir os 10 agentes isolados e integrar por último — problemas de sincronia, custo e formato de assets só apareceriam no fim, o pior momento para descobri-los.

---

## 5. Cortes YAGNI (v1)

| Cortado | Motivo | Volta quando |
|---------|--------|--------------|
| **Veo (cenas em vídeo)** | Imagen + Ken Burns entrega long-form a fração do custo | Após validar qualidade do pipeline |
| **Variações A/B de thumbnail** | 1 thumbnail boa basta para validar | Otimização de CTR |
| **Multi-idioma ativo no render** | Detecta idioma do título, mas foca 1 idioma | Motor estável |
| **Auth / billing / multi-tenant** | Não bloqueia validar o pipeline | Antes do lançamento público |
| **Shorts + long-form juntos** | Long-form primeiro (escolha do usuário) | 2ª iteração |
| **Publicação automática no YouTube** | Download do MP4 fecha o ciclo | Pós-MVP |

---

## 6. Amostras para Grounding (a coletar)

- [x] **Prompt Mestre de Conteúdo (aprovado)** — `.claude/sdd/samples/MASTER_CONTENT_PROMPT.md`. Ground truth dos agentes Roteirista + Thumbnail + SEO + Tags + Auditor.
- [x] **Guia de Estilo Visual (aprovado)** — `.claude/sdd/samples/VISUAL_STYLE.md`. Estilo "Biblical Wealth Storybook Illustration" + template de prompt Imagen + sufixo de estilo fixo. Calibra Storyboard + Gerador de Imagens.
- [ ] **Vídeo(s) de referência** — 1–3 links de canais/vídeos dark de finanças (ritmo/edição)
- [ ] **Títulos de teste** — 2–5 títulos reais para rodar primeiro no pipeline

> Ação para `/define`: anexar os assets pendentes; prompt mestre e guia visual já calibram roteiro/SEO/thumbnail/tags/cenas.

---

## 7. Rascunho de Requisitos (entrada para `/define`)

### Funcionais
- **RF0** — Saída estruturada (JSON: `script`, `thumbnail_prompt`, `seo_description`, `tags[]`) parseável a partir do Prompt Mestre, para alimentar storyboard/TTS/legendas.
- **RF1** — Receber um título e criar um Job persistido com máquina de estados.
- **RF2** — Detectar idioma, nicho, persona e keyword principal a partir do título.
- **RF3** — Gerar briefing estratégico (ângulo, dor, gatilho de retenção, CTA, promessa).
- **RF4** — Gerar roteiro long-form (1.800–2.200 palavras) em 6 blocos via Claude.
- **RF5** — Auditar originalidade (frases/CTAs/histórias/versículos repetidos) e regenerar trechos.
- **RF6** — Gerar descrição SEO, 20 tags e prompt de thumbnail.
- **RF7** — Quebrar o roteiro em storyboard por cena (narração, visual prompt, transição, duração).
- **RF8** — Gerar 1 imagem por cena (Imagen) aplicando o estilo "Biblical Wealth Storybook Illustration" via `STYLE_SUFFIX` fixo (`.claude/sdd/samples/VISUAL_STYLE.md`), em 16:9.
- **RF9** — Gerar narração (Gemini TTS) com timestamps.
- **RF10** — Gerar legendas SRT sincronizadas (Whisper).
- **RF11** — Renderizar MP4 (Remotion: Ken Burns/zoom/legendas animadas; FFmpeg: export/normalização) em Cloud Run Job.
- **RF12** — Salvar MP4 + assets no Cloud Storage e expor link de download no painel.
- **RF13** — Painel mostra progresso por etapa e permite retry/resume.
- **RF14** — **Memória anti-repetição por canal**: armazenar frases de intro, versículos, personagens e CTAs já usados; injetar como restrição negativa no prompt para cumprir a regra "Proibido repetir padrões".
- **RF15** — Validar contagem de palavras do roteiro (1.800–2.200); se fora do range, regenerar (loop do Auditor).
- **RF16** — Mapeamento idioma→tradição religiosa (Bíblia para pt/coreano/russo/tagalog; Alcorão/Hadith para árabe) e idioma de saída (thumbnail sempre em inglês).

### Não-funcionais
- **RNF1** — Cada etapa idempotente e retomável (retry sem reprocessar etapas concluídas).
- **RNF2** — Orçamento de custo por vídeo monitorável (chamadas de API contabilizadas por Job).
- **RNF3** — Output YouTube long-form: 1920×1080, 30 FPS, H.264, áudio AAC.
- **RNF4** — Aderência aos inegociáveis editoriais (validado pelo Auditor).
- **RNF5** — Segredos (chaves de API) fora do código (Secret Manager).

### Restrições
- Nativo GCP (Cloud Run/Jobs, Storage, Cloud SQL/Firestore, Pub/Sub).
- Multi-LLM: Claude (roteiro) + Gemini (orquestração/SEO/storyboard).
- Render via Remotion + FFmpeg.

---

## 8. Riscos & Questões Abertas

| Risco / Questão | Notas |
|-----------------|-------|
| **Custo por vídeo** | Imagen (N cenas) + TTS (12–15min) + LLMs. Definir teto e contabilização no `/define`. |
| **Sincronia áudio↔imagem↔legenda** | Duração da narração define a timeline; storyboard precisa de durações reais pós-TTS. |
| **Tempo de render** em Cloud Run Job | Long-form pode exceder timeouts; validar limites e GPU. |
| **Quantidade de cenas** | Quantas imagens para 12–15min? (ex.: 1 img a cada ~15–20s). Definir no storyboard. |
| **Backend: Python vs Node** | Spec sugere FastAPI ou Next API Routes; Remotion é Node/React. Decidir no `/design`. |
| **Banco: Cloud SQL vs Firestore** | Máquina de estados favorece SQL; decidir no `/design`. |
| **Chaves Anthropic + Google** | Provisionar e proteger antes do `/build`. |
| **Consistência de personagem entre cenas** | `STYLE_SUFFIX` garante estilo, mas não o mesmo rosto de Salomão em N cenas. Avaliar seed fixo / imagem de referência no `/design` (limitação do Imagen). |
| **Dois estilos visuais distintos** | Cenas = storybook 2D (Imagen); Thumbnail = minimalismo psicológico/chiaroscuro (Midjourney, em inglês). Intencional — não unificar. |

---

## 9. Próximo Passo

```bash
/define .claude/sdd/features/BRAINSTORM_VIDEO_PIPELINE.md
```

Antes (ou durante) o `/define`, anexar as **amostras** da seção 6 para grounding.

---

_Gerado por `/brainstorm` (Fase 0 — AgentSpec) em 2026-06-04._
