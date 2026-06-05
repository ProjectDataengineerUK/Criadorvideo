# DEFINE: Pipeline de Produção Automática de Vídeo (BibleFinance Studio AI)

> App que transforma um único título em um vídeo long-form (12–15 min) pronto para download em MP4 — roteiro, SEO, thumbnail, narração, imagens, legendas e render automáticos, nativo GCP.

## Metadata

| Attribute | Value |
|-----------|-------|
| **Feature** | VIDEO_PIPELINE |
| **Date** | 2026-06-04 |
| **Author** | define-agent (jonataslimac@gmail.com) |
| **Status** | Ready for Design |
| **Clarity Score** | 15/15 |
| **Origem** | `.claude/sdd/features/BRAINSTORM_VIDEO_PIPELINE.md` |

---

## Problem Statement

Produzir vídeos long-form de qualidade no nicho dark/faceless de finanças bíblicas exige horas de roteiro, narração, busca/edição de imagens, legendagem e render — o que limita o creator a poucos vídeos e o impede de escalar sem perder a política de "conteúdo único" do YouTube. O app colapsa todo esse trabalho em **"digitar título → baixar MP4"**, gerando conteúdo 100% único, autêntico e alinhado a princípios bíblicos, com custo e tempo previsíveis.

---

## Target Users

| User | Role | Pain Point |
|------|------|------------|
| **Creator / Operador** | Dono do canal dark de finanças bíblicas | Gasta horas por vídeo; não consegue escalar; risco de cair em "conteúdo repetitivo/gerado em massa" do YouTube |
| **Espectador final** | Iniciante em finanças, 25–50 anos | Quer sair do básico e ganhar maturidade financeira com exemplos bíblicos claros, sem sensacionalismo nem promessa de enriquecimento rápido |

---

## Goals

| Priority | Goal |
|----------|------|
| **MUST** | Fatia vertical end-to-end: 1 título → 1 MP4 long-form (12–15min) pronto para download |
| **MUST** | Orquestração por máquina de estados de Job, com workers idempotentes e retry/resume por etapa |
| **MUST** | Conteúdo gerado pelo Prompt Mestre aprovado (roteiro 6 blocos, 1.800–2.200 palavras, SEO, 20 tags, thumbnail prompt) |
| **MUST** | Cenas com estilo visual consistente ("Biblical Wealth Storybook Illustration") via Imagen + `STYLE_SUFFIX` |
| **MUST** | Narração (TTS) + legendas SRT sincronizadas + efeitos Ken Burns no render |
| **MUST** | Custo ≤ ~US$ 2/vídeo e turnaround ≤ ~15 min |
| **SHOULD** | Memória anti-repetição por canal (versículos/personagens/CTAs/intros já usados) |
| **SHOULD** | Painel web (Next.js) com progresso por etapa e link de download |
| **SHOULD** | Contabilização de custo de API por Job |
| **COULD** | Whisper para timestamps de palavra (alternativa: timestamps do próprio TTS) |
| **COULD** | Reprocessar/regenerar uma etapa isolada pelo painel |

---

## Success Criteria

- [ ] A partir de 1 título, o app entrega 1 MP4 **1920×1080, 30 FPS, H.264, áudio AAC** pronto para download
- [ ] Roteiro gerado fica **entre 1.800 e 2.200 palavras** (validado programaticamente; regenera se fora)
- [ ] Vídeo final tem **duração de 12–15 min** de locução
- [ ] **~50–90 imagens** por vídeo (1 imagem a cada ~10–15s), todas no estilo storybook consistente
- [ ] **Custo total de APIs ≤ ~US$ 2** por vídeo (medido e reportado por Job)
- [ ] **Turnaround ≤ ~15 min** do título ao MP4 disponível
- [ ] Áudio, imagens e legendas **sincronizados** (legenda casa com a narração; imagem casa com o trecho narrado)
- [ ] Pacote SEO completo: descrição (4 frases) + **20 tags** + thumbnail prompt (inglês), no idioma do título
- [ ] Uma falha em qualquer etapa permite **retry sem reprocessar** as etapas já concluídas
- [ ] Saída do Prompt Mestre **parseável** em JSON (`script`, `thumbnail_prompt`, `seo_description`, `tags[]`)

---

## Acceptance Tests

| ID | Scenario | Given | When | Then |
|----|----------|-------|------|------|
| AT-001 | Happy path completo | Título válido em pt-BR | Usuário cria um Job | MP4 long-form (12–15min, 1080p) disponível para download em ≤15min, custo ≤~US$2 |
| AT-002 | Roteiro fora do range | Geração retorna 1.500 palavras | Auditor valida contagem | Etapa de roteiro é regenerada até ficar em 1.800–2.200 |
| AT-003 | Falha na geração de imagem | Imagen falha na cena 37 | Worker de imagens roda retry | Só a cena 37 é regenerada; cenas 1–36 e etapas anteriores não reprocessam |
| AT-004 | Detecção de idioma | Título em árabe | Pipeline detecta idioma | Roteiro/SEO/tags em árabe com citação Alcorão/Hadith; thumbnail prompt em inglês |
| AT-005 | Anti-repetição | Já existem 5 vídeos no canal | Novo roteiro é gerado | Versículo/personagem/CTA/intro não repetem os já usados (restrição negativa aplicada) |
| AT-006 | Consistência visual | Storyboard com 60 cenas | Imagens são geradas | Todas seguem o `STYLE_SUFFIX` (golden hour, storybook, paleta ouro/âmbar), 16:9 |
| AT-007 | Sincronização legenda | Narração + SRT gerados | Render monta o vídeo | Legendas aparecem alinhadas (±tolerância) ao áudio correspondente |
| AT-008 | Inegociáveis editoriais | Roteiro gerado | Auditor revisa conteúdo | Sem promessa de enriquecimento rápido, sensacionalismo, manipulação ou recomendação sem fundamento |
| AT-009 | Estouro de custo | Job ultrapassa teto durante execução | Contador de custo excede ~US$2 | Job sinaliza alerta de custo (não falha silenciosamente) |
| AT-010 | Retomada de render | Render falha por timeout | Job é retomado | Render reinicia da etapa de render usando assets já gerados, sem refazer roteiro/voz/imagens |

---

## Out of Scope

- **Veo / cenas em vídeo** — v1 usa Imagen + Ken Burns; Veo seletivo volta após validar qualidade
- **Variações A/B de thumbnail** — 1 thumbnail por vídeo
- **Multi-idioma ativo no render** — detecta idioma, mas foco operacional em 1 idioma na v1
- **Auth / billing / multi-tenant** — sem login/cobrança na v1
- **Shorts (vertical 9:16)** — só long-form 16:9 na v1
- **Publicação automática no YouTube** — entrega para download; publicação é manual
- **Editor manual / timeline editável pelo usuário** — pipeline é automático ponta-a-ponta

---

## Constraints

| Type | Constraint | Impact |
|------|------------|--------|
| Technical | Nativo GCP (Cloud Run, Cloud Run Jobs, Cloud Storage, Pub/Sub, banco) | Define infra de fila, workers e render |
| Technical | Multi-LLM: Claude (roteiro/storytelling) + Gemini (estratégia/SEO/storyboard) | Duas integrações de LLM + 2 conjuntos de chaves |
| Technical | Render via Remotion (Node/React) + FFmpeg | Componente de render é Node, mesmo que backend seja Python |
| Technical | Saída do Prompt Mestre deve ser parseável (JSON estruturado) | Steps a jusante dependem de campos confiáveis |
| Cost | ≤ ~US$ 2 de APIs por vídeo | Imagen (não Veo), TTS econômico, ~50–90 imagens |
| Performance | Turnaround ≤ ~15 min | Render long-form precisa caber no limite do Cloud Run Job |
| Editorial | Inegociáveis (sem enriquecimento rápido/sensacionalismo/manipulação/recomendação sem fundamento) | Auditor obrigatório no pipeline |
| Security | Chaves de API fora do código (Secret Manager) | Sem segredos no repositório |

---

## Technical Context

| Aspect | Value | Notes |
|--------|-------|-------|
| **Deployment Location** | Monorepo GCP — serviços Cloud Run + Cloud Run Job de render (estrutura final no `/design`) | `biblefinance-web`, `-api`, `-media-agent`, `-render-job` |
| **KB Domains** | GCP (Cloud Run/Jobs, Pub/Sub, Storage), GenAI/multi-agent orchestration, prompt engineering | Consultar no `/design` |
| **IaC Impact** | New resources | Cloud Run x2+, Cloud Run Job, Pub/Sub topics, Cloud Storage bucket, banco (Cloud SQL ou Firestore), Secret Manager |

---

## Assumptions

| ID | Assumption | If Wrong, Impact | Validated? |
|----|------------|------------------|------------|
| A-001 | Imagen + Ken Burns entrega qualidade visual aceitável para long-form | Precisaria de Veo (custo/tempo muito maiores; quebra teto de US$2) | [ ] |
| A-002 | Gemini TTS entrega narração natural de 12–15min dentro do teto de custo | Trocar por ElevenLabs (sobe custo, revisar teto) | [ ] |
| A-003 | Render long-form cabe no limite de tempo/recurso do Cloud Run Job | Precisaria de GPU / particionar render por segmentos | [ ] |
| A-004 | ~50–90 imagens + TTS + LLMs mantêm custo ≤ ~US$2 | Reduzir densidade de cenas ou trocar provedores | [ ] |
| A-005 | Imagen mantém consistência de personagem suficiente entre cenas via prompt+seed | Precisaria de referência de personagem / outro modelo | [ ] |
| A-006 | Saída do LLM pode ser forçada a JSON confiável (structured output) | Precisaria de camada de parsing/validação mais robusta | [ ] |

> Validar A-001, A-003 e A-004 cedo — são as que mais impactam viabilidade (qualidade, tempo, custo).

---

## Clarity Score Breakdown

| Element | Score (0-3) | Notes |
|---------|-------------|-------|
| Problem | 3 | Dor, público e solução claros e específicos |
| Users | 3 | Operador (creator) e espectador final, ambos com dor |
| Goals | 3 | MUST/SHOULD/COULD priorizados |
| Success | 3 | Métricas numéricas: custo ≤US$2, ≤15min, 1.800–2.200 palavras, 50–90 imagens, 1080p/30fps |
| Scope | 3 | Out of scope explícito (Veo, auth, Shorts, publicação...) |
| **Total** | **15/15** | |

---

## Open Questions

Não-bloqueantes (resolver no `/design`):

1. **Backend Python (FastAPI) vs Node** — Remotion é Node; avaliar serviço de render separado em Node e API/workers em Python, ou stack Node única.
2. **Banco: Cloud SQL (PostgreSQL) vs Firestore** — máquina de estados favorece SQL relacional.
3. **Whisper vs timestamps nativos do TTS** para legendas — qual dá melhor sincronia/custo.
4. **GPU no Cloud Run Job** para render — necessário ou CPU basta no limite de 15min.
5. **Provedor de voz definitivo** — Gemini TTS (default) vs ElevenLabs (qualidade) dentro do teto.

Grounding ainda desejável (não bloqueia `/design`):
- Vídeo(s) de referência de ritmo/edição
- Títulos de teste reais

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-04 | define-agent | Versão inicial a partir do BRAINSTORM; success criteria mensuráveis (custo/tempo/densidade) |

---

## Next Step

**Ready for:** `/design .claude/sdd/features/DEFINE_VIDEO_PIPELINE.md`
