import OpenAI from "openai";

let _client: OpenAI | null = null;

function client(): OpenAI {
  if (!_client) {
    _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _client;
}

export async function chat(
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const model = process.env.LLM_MODEL || "gpt-4o";
  const res = await client().chat.completions.create({
    model,
    temperature: 0.2,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  return res.choices[0]?.message?.content ?? "";
}

export async function chatJson<T = Record<string, unknown>>(
  systemPrompt: string,
  userPrompt: string,
): Promise<T> {
  const model = process.env.LLM_MODEL || "gpt-4o";
  const res = await client().chat.completions.create({
    model,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  const raw = res.choices[0]?.message?.content ?? "{}";
  return JSON.parse(raw) as T;
}
