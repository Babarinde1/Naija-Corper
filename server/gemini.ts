import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY?.trim() || '';

export const isGeminiConfigured = (): boolean => {
  const key = process.env.GEMINI_API_KEY?.trim() || '';
  return key.length > 10 && key !== 'MY_GEMINI_API_KEY';
};

// Shared default Interactions client (core text & RAG reasoning)
export const ai = new GoogleGenAI({
  apiKey: apiKey || 'unconfigured',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for STT (gemini-3.5-transcribe) & TTS (gemini-3.8-flash-lite-tts)
export const audioAi = new GoogleGenAI({
  apiKey: apiKey || 'unconfigured',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Live API (BidiGenerateContent - gemini-4-live)
export const liveAi = new GoogleGenAI({
  apiKey: apiKey || 'unconfigured',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export function getActiveAiClient(): GoogleGenAI {
  const currentKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!currentKey || currentKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Check Settings > Secrets or switch to Local Retrieval Mode.');
  }
  return new GoogleGenAI({
    apiKey: currentKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export function getActiveAudioClient(): GoogleGenAI {
  const currentKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!currentKey || currentKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured for audio services.');
  }
  return new GoogleGenAI({
    apiKey: currentKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export async function generateGeminiGroundedAnswer(params: {
  systemInstruction: string;
  prompt: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium';
}): Promise<string> {
  const client = getActiveAiClient();
  const interaction = await client.interactions.create({
    model: 'gemini-helium',
    input: params.prompt,
    system_instruction: params.systemInstruction,
    generation_config: {
      thinking_level: params.thinkingLevel ?? 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Empty response returned by Gemini.');
  }
  return text;
}

export async function transcribeAudioWithGemini(base64Audio: string, mimeType: string): Promise<string> {
  const client = getActiveAudioClient();
  const allowedMimeTypes = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/ogg',
    'audio/x-m4a',
  ]);
  const safeMime = mimeType.split(';')[0].trim().toLowerCase();
  const resolvedMime = allowedMimeTypes.has(safeMime) ? safeMime : 'audio/webm';

  const interaction = await client.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: resolvedMime,
      },
      {
        type: 'text',
        text: 'Transcribe this Nigerian English or general English speech accurately, preserving NYSC terms such as NYSC, CDS, PPA, LGI, ZIO, SAED, call-up letter, clearance, redeployment, and Abuja.',
      },
    ],
    store: false,
  });

  return (interaction.output_text ?? '').trim();
}

export async function synthesizeSpeechWithGemini(
  text: string,
  voice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Kore'
): Promise<{ data: string; mimeType: string }> {
  const client = getActiveAudioClient();
  const trimmed = text.slice(0, 1200);

  const interaction = await client.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: trimmed,
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Warm, clear, calm, helpful public guidance voice with natural pacing',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('TTS returned no audio data.');
  }

  return {
    data: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export interface PostingLetterExtraction {
  state: string;
  ppaName: string;
  ppaAddress: string;
  lga: string;
  lgaSecretariatHint: string;
  confidence: 'high' | 'medium' | 'low';
  notes: string;
}

export async function extractPostingLetterDetails(
  base64Data: string,
  mimeType: string
): Promise<PostingLetterExtraction> {
  const client = getActiveAiClient();
  const safeMime = mimeType.split(';')[0].trim().toLowerCase();
  const isPdf = safeMime === 'application/pdf';

  const mediaBlock = isPdf
    ? {
        type: 'document' as const,
        data: base64Data,
        mime_type: 'application/pdf',
      }
    : {
        type: 'image' as const,
        data: base64Data,
        mime_type: safeMime,
      };

  const interaction = await client.interactions.create({
    model: 'gemini-helium',
    input: [
      mediaBlock,
      {
        type: 'text',
        text: [
          'Read this Nigerian NYSC Posting Letter (or PPA posting slip/text screenshot).',
          'Extract ONLY the deployment location details needed for map directions:',
          '- state: Nigerian state of deployment (or "FCT (Abuja)")',
          '- ppaName: Name of the Place of Primary Assignment (employer, school, hospital, ministry, or company)',
          '- ppaAddress: Street address, town, or location description of the PPA',
          '- lga: Local Government Area (or Area Council in FCT)',
          '- lgaSecretariatHint: Any Local Government Secretariat or council office mentioned, or empty string if none',
          '- confidence: "high", "medium", or "low" based on how readable the document is',
          '- notes: Short helpful note if any detail is blurry or missing (do NOT include personal phone numbers, BVN, NIN, or call-up IDs)',
          'Return empty strings for any field not clearly visible. Never fabricate addresses.',
        ].join('\n'),
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          state: { type: 'string' },
          ppaName: { type: 'string' },
          ppaAddress: { type: 'string' },
          lga: { type: 'string' },
          lgaSecretariatHint: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          notes: { type: 'string' },
        },
        required: ['state', 'ppaName', 'ppaAddress', 'lga', 'lgaSecretariatHint', 'confidence', 'notes'],
      },
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const raw = (interaction.output_text ?? '').trim();
  if (!raw) {
    throw new Error('Could not read the posting letter. Please upload a clearer photo or type the address.');
  }

  let parsed: Partial<PostingLetterExtraction>;
  try {
    parsed = JSON.parse(raw) as Partial<PostingLetterExtraction>;
  } catch {
    throw new Error('Could not extract structured address details from this image. Please try typing them.');
  }

  const clean = (v: unknown, max = 220) =>
    typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

  const conf = parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
    ? parsed.confidence
    : 'low';

  return {
    state: clean(parsed.state, 80),
    ppaName: clean(parsed.ppaName, 160),
    ppaAddress: clean(parsed.ppaAddress, 240),
    lga: clean(parsed.lga, 100),
    lgaSecretariatHint: clean(parsed.lgaSecretariatHint, 180),
    confidence: conf,
    notes: clean(parsed.notes, 240),
  };
}
