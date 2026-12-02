import {
  isDeepSeekEndpoint,
  resolveChatCompletionsUrl,
  type TranslateSettings,
} from "./settings";

export type TranslateClientOptions = Pick<
  TranslateSettings,
  "apiBaseUrl" | "apiKey" | "model" | "targetLanguage" | "provider"
>;

export async function translateMarkdownChunk(
  chunk: string,
  options: TranslateClientOptions,
  signal?: AbortSignal,
): Promise<string> {
  const endpoint = resolveChatCompletionsUrl(options.apiBaseUrl);
  const deepseek = isDeepSeekEndpoint(options);

  const body: Record<string, unknown> = {
    model: options.model,
    temperature: 0.2,
    stream: false,
    messages: [
      {
        role: "system",
        content: [
          `You are a precise academic translator. Translate the user's Markdown into ${options.targetLanguage}.`,
          "Hard rules:",
          "- Preserve Markdown structure exactly: headings, lists, tables, emphasis, links, images.",
          "- Do NOT translate or alter URLs, image paths, link targets, HTML tags/attributes, or code fences.",
          "- Keep citation links like [1](#ref-1) unchanged except you may keep the visible number.",
          "- Keep figure/table labels' numbers (Figure 1, Table 2) but translate surrounding caption prose.",
          "- Do not add explanations, notes, or wrapping code fences.",
          "- Output only the translated Markdown.",
        ].join("\n"),
      },
      {
        role: "user",
        content: chunk,
      },
    ],
  };

  // DeepSeek thinking mode can inflate latency/cost for translation; disable it.
  if (deepseek) {
    body.thinking = { type: "disabled" };
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Translate API ${response.status} (${endpoint}): ${detail.slice(0, 300) || response.statusText}`,
    );
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("Translate API returned empty content.");
  }

  return stripWrappingFence(content);
}

function stripWrappingFence(text: string): string {
  const match = text.match(/^```(?:markdown|md)?\r?\n([\s\S]*?)\r?\n```$/i);
  return match ? match[1].trim() : text;
}
