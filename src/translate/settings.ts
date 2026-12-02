import * as vscode from "vscode";

export type TranslateProvider = "openai" | "deepseek" | "custom";

export interface TranslateSettings {
  provider: TranslateProvider;
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  targetLanguage: string;
  fileSuffix: string;
  chunkChars: number;
}

const PROVIDER_DEFAULTS: Record<
  Exclude<TranslateProvider, "custom">,
  { apiBaseUrl: string; model: string }
> = {
  openai: {
    apiBaseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  deepseek: {
    // Official OpenAI-compatible base; both / and /v1 work.
    apiBaseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
  },
};

export function getTranslateSettings(): TranslateSettings | undefined {
  const config = vscode.workspace.getConfiguration("papershelf");
  const provider = normalizeProvider(config.get<string>("translate.provider", "deepseek"));
  const defaults = provider === "custom" ? undefined : PROVIDER_DEFAULTS[provider];

  const apiBaseUrl = (
    config.get<string>("translate.apiBaseUrl", "") ||
    defaults?.apiBaseUrl ||
    PROVIDER_DEFAULTS.deepseek.apiBaseUrl
  ).trim();
  const apiKey = config.get<string>("translate.apiKey", "").trim();
  const model = (
    config.get<string>("translate.model", "") ||
    defaults?.model ||
    PROVIDER_DEFAULTS.deepseek.model
  ).trim();
  const targetLanguage = config.get<string>("translate.targetLanguage", "Simplified Chinese").trim();
  const fileSuffix = config.get<string>("translate.fileSuffix", "zh").trim() || "zh";
  const chunkChars = config.get<number>("translate.chunkChars", 3500);

  if (!apiKey) {
    void vscode.window.showWarningMessage(
      "PaperShelf: set papershelf.translate.apiKey before translating.",
    );
    return undefined;
  }

  if (!apiBaseUrl || !model) {
    void vscode.window.showWarningMessage(
      "PaperShelf: translate.apiBaseUrl / translate.model are required (or choose provider deepseek/openai).",
    );
    return undefined;
  }

  return {
    provider,
    apiBaseUrl: normalizeApiBaseUrl(apiBaseUrl, provider),
    apiKey,
    model,
    targetLanguage: targetLanguage || "Simplified Chinese",
    fileSuffix,
    chunkChars: Number.isFinite(chunkChars) && chunkChars >= 800 ? chunkChars : 3500,
  };
}

function normalizeProvider(value: string | undefined): TranslateProvider {
  const normalized = (value ?? "deepseek").trim().toLowerCase();
  if (normalized === "openai" || normalized === "deepseek" || normalized === "custom") {
    return normalized;
  }
  return "deepseek";
}

/**
 * Accept common DeepSeek/OpenAI base forms:
 * - https://api.deepseek.com
 * - https://api.deepseek.com/v1
 * - https://api.openai.com/v1
 */
export function normalizeApiBaseUrl(apiBaseUrl: string, provider: TranslateProvider): string {
  let base = apiBaseUrl.trim().replace(/\/+$/, "");
  base = base.replace(/\/chat\/completions$/i, "");

  if (provider === "deepseek" || /api\.deepseek\.com/i.test(base)) {
    // Prefer the documented root; /v1 is also fine and kept if user set it.
    if (/^https?:\/\/api\.deepseek\.com$/i.test(base)) {
      return base;
    }
  }

  return base;
}

export function resolveChatCompletionsUrl(apiBaseUrl: string): string {
  const base = apiBaseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(base)) {
    return base;
  }
  // OpenAI style: .../v1 + /chat/completions
  // DeepSeek style: https://api.deepseek.com + /chat/completions
  return `${base}/chat/completions`;
}

export function isDeepSeekEndpoint(settings: Pick<TranslateSettings, "provider" | "apiBaseUrl" | "model">): boolean {
  return (
    settings.provider === "deepseek" ||
    /api\.deepseek\.com/i.test(settings.apiBaseUrl) ||
    /^deepseek-/i.test(settings.model)
  );
}
