// Mudlark Index vision reader. POST {image: base64, mime} -> Gemini structured read.
// The API key lives only in the GEMINI_API_KEY environment variable on the host.
const PROMPT = `You are the reader for a jewelry price index. Look at this photo of a piece of jewelry.
Return ONLY a JSON object, no other text, with these fields:
type: one of chain, bracelet, ring, pendant, earrings, other, not_jewelry
style: cuban, franco, rope, figaro, box, curb, other, or unknown
metal_color: yellow, white, rose, mixed, or unknown
karat_stamp: any hallmark or stamp text you can actually read in the photo, else null
width_mm_estimate: a number if the link width can be estimated against something in frame, else null
length_estimate: a short string if length can be estimated, else null
build_guess: solid, hollow, or unknown
confidence: a number from 0 to 1 for the type and style read
cannot_tell: array of short strings naming what this photo cannot prove
Rules: never guess a weight. Never invent a stamp you cannot read. If it is not jewelry, say so in type.`;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', 'https://pinmy444-lab.github.io');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'reader not configured' });
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'bad json' }); }
  }
  const { image, mime } = body || {};
  if (!image || !/^image\/(jpeg|png|webp)$/.test(mime || '')) {
    return res.status(400).json({ error: 'a jpeg, png or webp image is required' });
  }
  if (image.length > 6000000) return res.status(413).json({ error: 'image too large' });
  const payload = {
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
  };
  let r;
  try {
    r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(payload),
    });
  } catch { return res.status(502).json({ error: 'reader unreachable' }); }
  if (!r.ok) return res.status(502).json({ error: 'reader unavailable' });
  const out = await r.json();
  const text = out && out.candidates && out.candidates[0] && out.candidates[0].content &&
    out.candidates[0].content.parts && out.candidates[0].content.parts[0] &&
    out.candidates[0].content.parts[0].text;
  if (!text) return res.status(502).json({ error: 'empty read' });
  try { return res.status(200).json(JSON.parse(text)); }
  catch { return res.status(502).json({ error: 'unreadable read' }); }
}
