export type Tradition = "bible" | "quran";

interface LanguageProfile {
  code: string;
  tradition: Tradition;
}

const PROFILES: Record<string, LanguageProfile> = {
  pt: { code: "pt", tradition: "bible" },
  ko: { code: "ko", tradition: "bible" },
  ru: { code: "ru", tradition: "bible" },
  tl: { code: "tl", tradition: "bible" },
  en: { code: "en", tradition: "bible" },
  es: { code: "es", tradition: "bible" },
  ar: { code: "ar", tradition: "quran" },
};

const DEFAULT_PROFILE: LanguageProfile = { code: "pt", tradition: "bible" };

export function profileFor(languageCode: string): LanguageProfile {
  const key = languageCode.toLowerCase().split("-")[0] ?? "";
  return PROFILES[key] ?? DEFAULT_PROFILE;
}

export function traditionFor(languageCode: string): Tradition {
  return profileFor(languageCode).tradition;
}

export function scriptureSource(tradition: Tradition): string {
  return tradition === "quran"
    ? "Alcorão / Hadith"
    : "Bíblia (Antigo e Novo Testamento)";
}

export const THUMBNAIL_LANGUAGE = "en";
