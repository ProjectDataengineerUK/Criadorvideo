# Guia de Estilo Visual — Agente de Imagens (Imagen) + Storyboard

> **Ground truth / artefato aprovado** fornecido pelo usuário em 2026-06-04.
> Calibra os agentes: **Storyboard** (visual prompts por cena) e **Gerador de Imagens (Imagen)**.
> Objetivo: **consistência visual** entre todas as cenas de um vídeo e entre vídeos do canal.

---

## Nome do Estilo

**"Biblical Wealth Storybook Illustration"**
(alt.: *"Cinematic Medieval Animated Wisdom Illustration"*)

## Características Artísticas

**Ilustração**
- Arte digital 2D premium
- Estilo de livro infantil de luxo
- Inspiração Disney clássica + DreamWorks
- Traços suaves e limpos
- Personagens amigáveis e expressivos
- Sem realismo fotográfico
- Design narrativo focado em storytelling

**Personagens**
- Rostos calorosos e sábios
- Expressões emocionais exageradas
- Olhos grandes e amigáveis
- Reis, mercadores, sábios e aprendizes
- Vestimentas bíblicas e medievais detalhadas

**Composição**
- Cenário cinematográfico
- Regra dos terços
- Profundidade de campo ilustrada
- Narrativa clara em cada cena
- Interação mestre-aprendiz

**Iluminação**
- Golden Hour
- Luz dourada volumétrica
- Raios solares atravessando janelas
- Glow mágico suave
- Ambiente acolhedor

**Cores (paleta dominante)**
- Ouro envelhecido · Âmbar · Marrom quente · Bege pergaminho · Azul real · Verde oliva · Laranja queimado

**Atmosfera**
- Sabedoria antiga · Prosperidade · Educação financeira · Reino bíblico · História inspiradora · Tom espiritual e positivo

**Cenários**
- Palácios antigos · Salões reais · Bibliotecas medievais · Portos comerciais · Mercados históricos · Jerusalém antiga · Reino de Salomão

**Detalhes Visuais**
- Pergaminhos · Moedas douradas · Baús do tesouro · Mapas antigos · Manuscritos iluminados · Navios mercantes · Arquitetura bíblica

**Renderização**
- Ultra detailed illustration · 4K quality · Storybook painting · Hand-painted look · Soft shadows · Warm cinematic lighting · High detail textures

---

## Prompt Base (template para Imagen)

```
Premium biblical wealth storybook illustration, ancient kingdom of Solomon,
wise king teaching financial wisdom to young apprentice, warm golden hour lighting,
volumetric sun rays, rich medieval architecture, detailed parchment scrolls,
treasure chests, ancient commerce, cinematic composition,
Disney DreamWorks inspired illustration, ultra detailed digital painting,
magical glowing particles, warm amber and gold color palette, storytelling scene,
highly detailed characters, soft shadows, beautiful educational atmosphere,
luxury children's book artwork, 4k masterpiece
```

## Fórmula de Montagem do Prompt (por cena)

O Agente Storyboard preenche os blocos variáveis `[ ]` por cena; os blocos de estilo são **fixos** (garantem consistência):

```
[Personagem Principal]
+ [Ensinando Sabedoria Financeira]          ← ação da cena (variável)
+ [Contexto Bíblico / Reino de Salomão]      ← cenário (variável)
+ [Golden Hour Lighting]                      ← FIXO
+ [Luxury Storybook Illustration]             ← FIXO
+ [Disney DreamWorks Inspired]                ← FIXO
+ [Warm Gold Color Palette]                   ← FIXO
+ [Ancient Wealth Symbols]                    ← FIXO
+ [Cinematic Composition]                     ← FIXO
+ [Ultra Detailed Digital Painting]           ← FIXO
```

---

## Notas de implementação (para `/design`)

| Aspecto | Implicação técnica |
|---------|--------------------|
| **Sufixo de estilo fixo** | Manter os blocos FIXOS como constante (`STYLE_SUFFIX`) concatenada a todo visual prompt → consistência entre cenas. |
| **Consistência de personagem** | Estilo ajuda, mas o mesmo personagem (ex.: Salomão) pode variar entre cenas. Avaliar seed fixo / referência de personagem no `/design` (limitação conhecida de Imagen). |
| **Aspect ratio** | Long-form = 16:9. Garantir que o prompt/parametro de Imagen produza 1920×1080-compatível. |
| **Sem realismo fotográfico** | Reforço negativo: evitar "photorealistic" — é ilustração storybook 2D. |
| **Coerência com narração** | O visual prompt da cena deriva da narração daquele trecho (Storyboard liga texto→imagem). |
| **Alinhamento com Thumbnail** | A thumbnail (Midjourney, em inglês) tem estilo próprio (minimalismo psicológico/chiaroscuro) — **diferente** do estilo das cenas (storybook). São dois estilos distintos por design. |
