import * as vscode from "vscode";
import { resolveTranslateLanguage } from "./languages";
import { getTranslateApiKey } from "./secrets";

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
    apiBaseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
  },
};

export async function getTranslateSettings(): Promise<TranslateSettings | undefined> {
  const config = vscode.workspace.getConfiguration("papershelf");
  const provider = normalizeProvider(config.get<string>("translate.provider", "deepseek"));
  const defaults = provider === "custom" ? undefined : PROVIDER_DEFAULTS[provider];

  const apiKey = await getTranslateApiKey();
  if (!apiKey) {
    const setKey = "Set API Key";
    const choice = await vscode.window.showWarningMessage(
      "PaperShelf: translate API key is not set.",
      setKey,
    );
    if (choice === setKey) {
      await vscode.commands.executeCommand("papershelf.setTranslateApiKey");
    }
    return undefined;
  }

  let apiBaseUrl = "";
  let model = "";

  if (provider === "deepseek") {
    apiBaseUrl = PROVIDER_DEFAULTS.deepseek.apiBaseUrl;
    model = config.get<string>("translate.deepseekModel", PROVIDER_DEFAULTS.deepseek.model).trim();
  } else if (provider === "openai") {
    apiBaseUrl = PROVIDER_DEFAULTS.openai.apiBaseUrl;
    model = config.get<string>("translate.openaiModel", PROVIDER_DEFAULTS.openai.model).trim();
  } else {
    apiBaseUrl = config.get<string>("translate.apiBaseUrl", "").trim();
    model = config.get<string>("translate.customModel", "").trim();
  }

  if (!apiBaseUrl) {
    apiBaseUrl = defaults?.apiBaseUrl ?? "";
  }
  if (!model) {
    model = defaults?.model ?? "";
  }

  if (!apiBaseUrl || !model) {
    void vscode.window.showWarningMessage(
      provider === "custom"
        ? "PaperShelf: custom provider requires API Base URL and Model."
        : "PaperShelf: translate model is missing.",
    );
    return undefined;
  }

  const language = resolveTranslateLanguage(config.get<string>("translate.targetLanguage"));
  const chunkChars = config.get<number>("translate.chunkChars", 3500);

  return {
    provider,
    apiBaseUrl: normalizeApiBaseUrl(apiBaseUrl, provider),
    apiKey,
    model,
    targetLanguage: language.promptName,
    fileSuffix: language.fileSuffix,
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

export function normalizeApiBaseUrl(apiBaseUrl: string, provider: TranslateProvider): string {
  let base = apiBaseUrl.trim().replace(/\/+$/, "");
  base = base.replace(/\/chat\/completions$/i, "");

  if (provider === "deepseek" || /api\.deepseek\.com/i.test(base)) {
    if (/^https?:\/\/api\.deepseek\.com$/i.test(base)) {
      return base;
    }
    // Users sometimes paste /v1; keep it, DeepSeek accepts both.
  }

  return base;
}

export function resolveChatCompletionsUrl(apiBaseUrl: string): string {
  const base = apiBaseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(base)) {
    return base;
  }
  return `${base}/chat/completions`;
}

export function isDeepSeekEndpoint(
  settings: Pick<TranslateSettings, "provider" | "apiBaseUrl" | "model">,
): boolean {
  return (
    settings.provider === "deepseek" ||
    /api\.deepseek\.com/i.test(settings.apiBaseUrl) ||
    /^deepseek-/i.test(settings.model)
  );
}
