import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const providers: Record<string, { url: string; key: string; models: string[]; defaultModel: string }> = {
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", defaultModel: "llama-3.3-70b-versatile", models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "qwen-qwq-32b"] },
  gemini: { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: "GEMINI_API_KEY", defaultModel: "gemini-2.5-flash", models: ["gemini-2.5-flash", "gemini-2.5-pro"] },
  mistral: { url: "https://api.mistral.ai/v1/chat/completions", key: "MISTRAL_API_KEY", defaultModel: "mistral-small-latest", models: ["mistral-small-latest", "mistral-large-latest", "codestral-latest"] },
  openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", key: "OPENROUTER_API_KEY", defaultModel: "deepseek/deepseek-chat-v3-0324:free", models: ["deepseek/deepseek-chat-v3-0324:free", "deepseek/deepseek-r1:free", "meta-llama/llama-3.3-70b-instruct:free", "openai/gpt-oss-20b:free"] },
  deepseek: { url: "https://api.deepseek.com/chat/completions", key: "DEEPSEEK_API_KEY", defaultModel: "deepseek-chat", models: ["deepseek-chat", "deepseek-reasoner"] },
  chatgpt: { url: "https://api.openai.com/v1/chat/completions", key: "OPENAI_API_KEY", defaultModel: "gpt-4.1-mini", models: ["gpt-4.1-mini", "gpt-4o-mini"] },
  venice: { url: "https://api.venice.ai/api/v1/chat/completions", key: "VENICE_API_KEY", defaultModel: "zai-org-glm-5-2", models: ["zai-org-glm-5-2", "llama-3.3-70b", "mistral-31-24b", "deepseek-r1-671b"] },
};
const rateWindow = new Map<string, number[]>();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  // verify_jwt is enabled on this function. Require the signed-in user's JWT as an extra guard.
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ success: false, error: "Sign in to use Snowballz AI." }, 401);
  try {
    const body = await req.json();
    if (body.action === "models") {
      return json({ success: true, configured: Object.keys(providers).filter((id) => Boolean(Deno.env.get(providers[id].key))) });
    }
    const providerId = String(body.provider || "");
    const config = providers[providerId];
    if (!config) return json({ success: false, error: "That AI provider is not supported." }, 400);
    const key = Deno.env.get(config.key);
    if (!key) return json({ success: false, error: config.key + " is not configured in Supabase Edge Function Secrets." }, 503);
    const model = String(body.model || config.defaultModel).slice(0, 120);
    if (!config.models.includes(model)) return json({ success: false, error: "That model is not enabled for this provider." }, 400);

    const userKey = auth.slice(7, 80);
    const now = Date.now();
    const recent = (rateWindow.get(userKey) || []).filter((time) => now - time < 60_000);
    if (recent.length >= 20) return json({ success: false, error: "Snowballz AI is taking a short break. Try again in a minute." }, 429);
    recent.push(now);
    rateWindow.set(userKey, recent);

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages: Array<{ role: string; content: unknown }> = [];
    for (const item of rawMessages.slice(-10)) {
      if (!item || (item.role !== "user" && item.role !== "assistant")) continue;
      if (typeof item.content === "string") {
        messages.push({ role: item.role, content: item.content.slice(0, 12_000) });
      } else if (Array.isArray(item.content) && (providerId === "chatgpt" || providerId === "gemini")) {
        const parts = item.content.filter((part: any) =>
          part && ((part.type === "text" && typeof part.text === "string") ||
          (part.type === "image_url" && typeof part.image_url?.url === "string" && part.image_url.url.startsWith("data:image/") && part.image_url.url.length <= 5_000_000))
        ).slice(0, 2);
        if (parts.length) messages.push({ role: item.role, content: parts });
      }
    }
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ success: false, error: "Write a message before sending it to Snowballz AI." }, 400);

    const system = { role: "system", content: "You are Snowballz AI, a helpful, accurate assistant for the Snowballz community. Be friendly, practical, and clear. For coding help, provide complete working examples when useful. Be honest about uncertainty and never claim to have changed a user's site or account unless an action actually succeeded." };
    let upstream: Response;
    try {
      upstream = await fetch(config.url, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + key,
          "Content-Type": "application/json",
          ...(providerId === "openrouter" ? { "HTTP-Referer": "https://googleclassroom1234.github.io/SnowballzV2/", "X-Title": "Snowballz AI" } : {}),
        },
        body: JSON.stringify({ model, messages: [system, ...messages], temperature: 0.7, max_tokens: 1400 }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch {
      return json({ success: false, error: "Could not reach the AI provider. Please try again." }, 502);
    }
    const raw = await upstream.text();
    let result: any = null;
    try { result = raw ? JSON.parse(raw) : null; } catch { /* invalid upstream response */ }
    if (!upstream.ok) {
      const detail = result?.error?.message || result?.message || "The AI provider could not complete that request.";
      return json({ success: false, error: String(detail).slice(0, 300) }, upstream.status === 429 ? 429 : 502);
    }
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) return json({ success: false, error: "The AI provider returned an empty response. Try another model." }, 502);
    return json({ success: true, reply: reply.trim(), modelLabel: model });
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message.slice(0, 240) : "The AI request failed." }, 400);
  }
});
