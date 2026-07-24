const { logger } = require('../utils/logger');

const API_KEY  = process.env.GEMINI_API_KEY || null;
const MODEL    = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

function isConfigured() {
  return !!API_KEY;
}

/** Low-level call to the Gemini API. Returns the raw text response. */
async function generate(prompt, { temperature = 0.7, maxOutputTokens = 1024 } = {}) {
  if (!API_KEY) throw new Error('Gemini is not configured — set GEMINI_API_KEY in your environment.');

  const res = await fetch(`${ENDPOINT}?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature, maxOutputTokens },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini API error ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('') ?? '';
  if (!text) throw new Error('Gemini returned an empty response.');
  return text.trim();
}

/** Parses a JSON object out of a model response, tolerating ```json fences. */
function extractJson(text) {
  const cleaned = text.replace(/```json\s*|```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    logger.error('[AI] Failed to parse JSON from model response:', err, cleaned);
    return null;
  }
}

async function reviewApplication(answers) {
  const qa = answers.map(a => `Q: ${a.questionText}\nA: ${a.answer || '(no answer)'}`).join('\n\n');
  const prompt =
    'You are assisting Discord server staff in reviewing a staff-team application. ' +
    'Based on the answers below, respond with ONLY a JSON object (no markdown fences, no extra text) ' +
    'with this exact shape: {"score": <integer 0-100>, "strengths": ["..."], "concerns": ["..."], "recommendation": "accept"|"deny"|"interview", "summary": "one paragraph summary"}.\n\n' +
    `Application:\n${qa}`;

  const raw = await generate(prompt, { temperature: 0.3 });
  const parsed = extractJson(raw);
  if (!parsed) throw new Error('Could not parse the AI\'s response — try again.');
  return parsed;
}

async function translateText(text, targetLanguage) {
  return generate(
    `Translate the following text to ${targetLanguage}. Respond with ONLY the translation, no explanation:\n\n${text}`,
    { temperature: 0.2 },
  );
}

async function summarizeText(text) {
  return generate(
    `Summarize the following text in 2-4 concise sentences. Respond with ONLY the summary:\n\n${text}`,
    { temperature: 0.3 },
  );
}

async function rewriteText(text, style) {
  const styleInstruction = style ? ` in a ${style} tone` : ' to be clearer and more polished';
  return generate(
    `Rewrite the following text${styleInstruction}. Respond with ONLY the rewritten text:\n\n${text}`,
    { temperature: 0.6 },
  );
}

async function imagePrompt(description) {
  return generate(
    'Turn this rough idea into a single, detailed, vivid image-generation prompt suitable for an AI image ' +
    `generator (describe subject, style, lighting, composition, mood). Respond with ONLY the prompt, one paragraph:\n\n${description}`,
    { temperature: 0.8 },
  );
}

module.exports = { isConfigured, generate, reviewApplication, translateText, summarizeText, rewriteText, imagePrompt };
