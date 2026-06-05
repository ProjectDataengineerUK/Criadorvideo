import Anthropic from "@anthropic-ai/sdk";
import { VertexAI } from "@google-cloud/vertexai";
import type { ScriptResult, SeoResult, StoryboardScene, AuditResult } from "@bfs/core";
import { wordCountOk, countWords } from "@bfs/core";
import {
  SCRIPT_SYSTEM_PROMPT,
  SEO_SYSTEM_PROMPT,
  STORYBOARD_SYSTEM_PROMPT,
  buildScriptUserMessage,
  traditionFor,
  scriptureSource,
} from "@bfs/prompts";

const PROJECT = process.env.GCP_PROJECT ?? "";
const LOCATION = process.env.GCP_LOCATION ?? "us-central1";
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? "";

function vertexAI() {
  return new VertexAI({ project: PROJECT, location: LOCATION });
}

function geminiFlash() {
  return vertexAI().getGenerativeModel({ model: "gemini-2.0-flash-001" });
}

function geminiPro() {
  return vertexAI().getGenerativeModel({ model: "gemini-2.5-pro-preview-06-05" });
}

function anthropic() {
  return new Anthropic({ apiKey: ANTHROPIC_API_KEY });
}

async function callGemini(
  model: ReturnType<ReturnType<typeof vertexAI>["getGenerativeModel"]>,
  prompt: string,
  systemInstruction?: string,
): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
  const contents = [{ role: "user" as const, parts: [{ text: prompt }] }];
  const request = systemInstruction
    ? { contents, systemInstruction: { role: "system" as const, parts: [{ text: systemInstruction }] } }
    : { contents };
  const result = await model.generateContent(request);
  const candidate = result.response.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text ?? "";
  const usage = result.response.usageMetadata ?? {};
  return {
    text,
    inputTokens: usage.promptTokenCount ?? 0,
    outputTokens: usage.candidatesTokenCount ?? 0,
  };
}

function parseJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  return JSON.parse(cleaned) as T;
}

// gemini-2.0-flash: ~$0.10/1M input, ~$0.40/1M output (rough cents per token)
function flashCost(inputTokens: number, outputTokens: number): number {
  return Math.ceil((inputTokens * 0.0001 + outputTokens * 0.0004) * 100) / 100;
}

// gemini-2.5-pro: ~$1.25/1M input, ~$10/1M output
function proCost(inputTokens: number, outputTokens: number): number {
  return Math.ceil((inputTokens * 0.00125 + outputTokens * 0.01) * 100) / 100;
}

// claude-sonnet-4: $3/1M input, $15/1M output
function claudeCost(inputTokens: number, outputTokens: number): number {
  return Math.ceil((inputTokens * 0.003 + outputTokens * 0.015) * 100) / 100;
}

export interface AnalyzeResult {
  language: string;
  niche: string;
  persona: string;
  keyword: string;
  costCents: number;
}

export interface StrategyBriefing {
  angle: string;
  pain: string;
  retentionHook: string;
  cta: string;
  promise: string;
  costCents: number;
}

export interface ScriptInput {
  title: string;
  language: string;
  channelId: string;
  usedVerses?: string[];
  usedCharacters?: string[];
  usedCtas?: string[];
  usedIntros?: string[];
}

export interface SeoInput {
  title: string;
  language: string;
  script: string;
}

export interface StoryboardInput {
  script: string;
  language: string;
}

const ANALYZE_SYSTEM = `Você é um analista de conteúdo do YouTube especializado no nicho de finanças e espiritualidade.
Dado um título de vídeo, extraia as informações abaixo e responda APENAS com JSON válido no schema:
{
  "language": "<código BCP-47 do idioma do título, ex: pt, en, es>",
  "niche": "<sub-nicho identificado, ex: finanças pessoais, investimentos, sabedoria bíblica>",
  "persona": "<perfil do espectador-alvo, ex: jovem adulto endividado, empreendedor cristão>",
  "keyword": "<keyword principal de busca, 2-4 palavras>"
}`;

const STRATEGIZE_SYSTEM = `Você é um Estrategista de Elite do YouTube para o nicho de finanças com sabedoria espiritual.
Dado um título e a análise de nicho, crie o briefing estratégico do vídeo e responda APENAS com JSON válido no schema:
{
  "angle": "<ângulo único que diferencia este vídeo dos concorrentes>",
  "pain": "<dor financeira central do espectador-alvo>",
  "retentionHook": "<gancho de retenção para o meio do vídeo>",
  "cta": "<chamada para ação principal>",
  "promise": "<promessa de transformação do vídeo em 1 frase>"
}`;

export async function analyze(title: string): Promise<AnalyzeResult> {
  const model = geminiFlash();
  const { text, inputTokens, outputTokens } = await callGemini(
    model,
    `TÍTULO: ${title}`,
    ANALYZE_SYSTEM,
  );
  const parsed = parseJson<{ language: string; niche: string; persona: string; keyword: string }>(text);
  return { ...parsed, costCents: flashCost(inputTokens, outputTokens) };
}

export async function strategize(
  analysis: AnalyzeResult,
  title: string,
): Promise<StrategyBriefing> {
  const model = geminiPro();
  const prompt = `TÍTULO: ${title}\nIDIOMA: ${analysis.language}\nNICHO: ${analysis.niche}\nPERSONA: ${analysis.persona}\nKEYWORD: ${analysis.keyword}`;
  const { text, inputTokens, outputTokens } = await callGemini(model, prompt, STRATEGIZE_SYSTEM);
  const parsed = parseJson<Omit<StrategyBriefing, "costCents">>(text);
  return { ...parsed, costCents: proCost(inputTokens, outputTokens) };
}

export async function writeScript(input: ScriptInput): Promise<ScriptResult> {
  const tradition = traditionFor(input.language);
  const userMsg = buildScriptUserMessage({
    title: input.title,
    language: input.language,
    scriptureSource: scriptureSource(tradition),
    usedVerses: input.usedVerses ?? [],
    usedCharacters: input.usedCharacters ?? [],
    usedCtas: input.usedCtas ?? [],
    usedIntros: input.usedIntros ?? [],
  });

  const client = anthropic();
  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    system: SCRIPT_SYSTEM_PROMPT,
    messages: [{ role: "user", content: userMsg }],
  });

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");

  const parsed = parseJson<{
    script: string;
    language: string;
    usedVerse: string;
    usedCharacter: string;
    usedCta: string;
    usedIntro: string;
  }>(text);

  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;

  return {
    script: parsed.script,
    wordCount: countWords(parsed.script),
    language: parsed.language,
    usedVerse: parsed.usedVerse,
    usedCharacter: parsed.usedCharacter,
    usedCta: parsed.usedCta,
    usedIntro: parsed.usedIntro,
    costCents: claudeCost(inputTokens, outputTokens),
  };
}

const EDITORIAL_VIOLATIONS = [
  /enriquec\w+ rápido/i,
  /fique rico em/i,
  /ganhe dinheiro rápido/i,
  /get rich quick/i,
  /hazte rico/i,
];

export async function audit(script: ScriptResult): Promise<AuditResult> {
  const wordCountOkResult = wordCountOk(script.script);
  const editorialOk = !EDITORIAL_VIOLATIONS.some((re) => re.test(script.script));

  const reasons: string[] = [];
  if (!wordCountOkResult)
    reasons.push(`Contagem de palavras fora do intervalo: ${script.wordCount} (esperado 1800–2200)`);
  if (!editorialOk)
    reasons.push("Roteiro viola inegociáveis editoriais (promessa de enriquecimento rápido)");

  const passed = wordCountOkResult && editorialOk;
  return { passed, wordCountOk: wordCountOkResult, originalityOk: true, editorialOk, reasons };
}

export async function generateSeo(input: SeoInput): Promise<SeoResult> {
  const model = geminiFlash();
  const prompt = `TÍTULO: ${input.title}\nIDIOMA: ${input.language}\n\nROTEIRO:\n${input.script}`;
  const { text, inputTokens, outputTokens } = await callGemini(model, prompt, SEO_SYSTEM_PROMPT);
  const parsed = parseJson<{ seoDescription: string; tags: string[]; thumbnailPrompt: string }>(text);
  return { ...parsed, costCents: flashCost(inputTokens, outputTokens) };
}

export async function buildStoryboard(input: StoryboardInput): Promise<StoryboardScene[]> {
  const model = geminiFlash();
  const prompt = `IDIOMA: ${input.language}\n\nROTEIRO:\n${input.script}`;
  const { text, inputTokens, outputTokens } = await callGemini(model, prompt, STORYBOARD_SYSTEM_PROMPT);
  const parsed = parseJson<{ scenes: StoryboardScene[] }>(text);
  void inputTokens;
  void outputTokens;
  return parsed.scenes;
}
