import "server-only";

import OpenAI from "openai";

import { OPENAI_REQUEST_TIMEOUT_MS } from "@/features/ai-usage/policy";

export function createOpenAiClient(apiKey: string) {
  return new OpenAI({
    apiKey,
    // SDK debug logs can include private prompts and response bodies.
    logLevel: "off",
    maxRetries: 0,
    timeout: OPENAI_REQUEST_TIMEOUT_MS,
  });
}
