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
