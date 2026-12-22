import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export type AskResult =
  | { ok: true; text: string; model: string }
  | {
      ok: false;
      /** Why, for the code that shows a message. Never includes error text. */
      reason: "not_configured" | "busy" | "refused" | "failed";
    };

/**
 * One request to Claude, from the server only. The key and model come from the
 * environment (ANTHROPIC_API_KEY, ANTHROPIC_MODEL). It never throws, and the
 * errors it logs hold only a class name and status, never the request or reply.
 */
export async function askClaude(
  system: string,
  user: string,
): Promise<AskResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL;
  if (!apiKey || !model) return { ok: false, reason: "not_configured" };

  // One retry on top of the SDK's own handling, and a 45 s ceiling, so a slow
  // API ends in a friendly message before the page's time limit.
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 });
  try {
    const response = await client.messages.create({
      model,
      // Room for the model's own thinking as well as the short reply.
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: user }],
    });
    if (response.stop_reason === "refusal")
      return { ok: false, reason: "refused" };
    if (response.stop_reason === "max_tokens")
      return { ok: false, reason: "failed" };
    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("\n")
      .trim();
    if (!text) return { ok: false, reason: "failed" };
    return { ok: true, text, model: response.model };
  } catch (error) {
    const status =
      error instanceof Anthropic.APIError ? error.status : undefined;
    console.error("Anthropic request failed:", (error as Error)?.name, status);
    if (
      error instanceof Anthropic.RateLimitError ||
      error instanceof Anthropic.APIConnectionError ||
      error instanceof Anthropic.InternalServerError
    ) {
      return { ok: false, reason: "busy" };
    }
    return { ok: false, reason: "failed" };
  }
}
