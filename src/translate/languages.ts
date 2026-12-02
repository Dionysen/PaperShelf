export interface TranslateLanguageOption {
  /** Value stored in settings. */
  id: string;
  /** Prompt language name sent to the model. */
  promptName: string;
  /** Output filename suffix, e.g. paper.zh.md */
  fileSuffix: string;
}

export const TRANSLATE_LANGUAGES: TranslateLanguageOption[] = [
  { id: "Simplified Chinese", promptName: "Simplified Chinese", fileSuffix: "zh" },
  { id: "Traditional Chinese", promptName: "Traditional Chinese", fileSuffix: "zh-Hant" },
  { id: "English", promptName: "English", fileSuffix: "en" },
  { id: "Japanese", promptName: "Japanese", fileSuffix: "ja" },
  { id: "Korean", promptName: "Korean", fileSuffix: "ko" },
  { id: "French", promptName: "French", fileSuffix: "fr" },
  { id: "German", promptName: "German", fileSuffix: "de" },
  { id: "Spanish", promptName: "Spanish", fileSuffix: "es" },
  { id: "Russian", promptName: "Russian", fileSuffix: "ru" },
];

export function resolveTranslateLanguage(id: string | undefined): TranslateLanguageOption {
  const found = TRANSLATE_LANGUAGES.find((item) => item.id === id);
  return found ?? TRANSLATE_LANGUAGES[0];
}
