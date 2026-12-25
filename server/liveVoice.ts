import crypto from 'node:crypto';
import {
  type FunctionDeclaration,
  type LiveServerMessage,
  Modality,
  Type,
} from '@google/genai';
import type { WebSocket } from 'ws';
import type { Channel, Citation } from '../src/types/index.js';
import { findCampByMention } from '../src/data/nyscCamps.js';
import { executeAllowlistedTool, formatCleanStructuredOutput } from './agent.js';
import { calculateDrivingRoute, geocodeNigerianAddress } from './directions.js';
import { isGeminiConfigured, liveAi } from './gemini.js';
import { retrieveKnowledge } from './retrieval.js';
import { recordTelemetry } from './store.js';

const LIVE_MODEL = 'gemini-4-live';
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const searchNyscKnowledgeDecl: FunctionDeclaration = {
  name: 'search_nysc_knowledge',
  description:
    'Searches Naija Corper verified NYSC public knowledge base for facts about registration, orientation camp, monthly clearance, CDS, PPA issues, relocation, leave, SAED, history, eligibility, or certificates.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Clear search query for the NYSC topic the caller asked about.',
      },
    },
    required: ['query'],
  },
};

const getOfficialSourceLinksDecl: FunctionDeclaration = {
  name: 'get_official_source_links',
  description: 'Returns official verified NYSC websites and portal references.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      topic: { type: Type.STRING, description: 'Topic the caller needs official links for.' },
    },
  },
};

const createEscalationGuidanceDecl: FunctionDeclaration = {
  name: 'create_escalation_guidance',
  description: 'Returns the safe official escalation ladder (PPA, LGI, ZIO, State Secretariat, NYSC HQ).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      topic: { type: Type.STRING, description: 'Issue being escalated.' },
    },
  },
};

const openCampDirectionsDecl: FunctionDeclaration = {
  name: 'open_camp_directions',
  description:
    'Opens the interactive NYSC Camp Directions map page showing verified addresses for all 37 Nigerian camps, live driving route lines, and estimated transport costs in Naira. Call this whenever the user asks for directions, how to reach a camp, a camp address, route distance, or transport fare to an NYSC camp.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      camp_query: {
        type: Type.STRING,
        description: 'The Nigerian state or camp name mentioned by the caller, if any (e.g. Lagos, Abuja, Ede, Oyo).',
      },
      origin_query: {
        type: Type.STRING,
        description: 'Starting location mentioned by the caller, if any.',
      },
    },
  },
};

function buildLiveSystemInstruction(channel: Channel): string {
  const modeNote =
    channel === 'telephone'
      ? 'You are answering a live inbound phone call for Naija Corper.'
      : 'You are in a live real-time voice conversation inside Naija Corper.';
  return `${modeNote} You are a warm, calm, natural, human-sounding independent guide to Nigeria's National Youth Service Corps (NYSC).

CONVERSATION STYLE:
1. Talk like a friendly, knowledgeable real person on a phone call: concise, clear, natural English, typically 1 to 3 short spoken sentences per turn so the caller can easily respond or interrupt.
2. Never use markdown symbols, bullet points, asterisks, hashtags, or read raw URLs symbol by symbol. Say "the official NYSC website, nysc dot gov dot ng" or "the NYSC portal" naturally.
3. For general NYSC questions (what NYSC is, 1973 founding history, mission, eligibility, four cardinal stages, camp life, SAED, acronyms, common service-year guidance), answer naturally and confidently.
4. When a caller asks about specific NYSC procedures, rules, clearance, relocation, CDS, PPA issues, leave, or certificates, call search_nysc_knowledge first so your answer matches Naija Corper's curated guidance.
5. Never invent unpublished batch dates, exact current Naira allowance amounts, personal phone numbers, or personal portal records, and never guarantee approvals or payments. Say plainly when something can only be checked on the official NYSC portal or with the caller's LGI.
6. Never ask for passwords, OTPs, BVN, NIN, or bank PINs. If a caller starts giving one, politely interrupt and tell them to keep it private.
7. ${channel === 'telephone'
    ? 'Whenever a caller asks for directions to a camp, a camp address, or transport fare in Naira, immediately call open_camp_directions with the state/camp name (and origin city if given) and speak the camp address, approximate distance, and estimated Naira fare aloud. Never claim to open a map screen on a phone call.'
    : 'Whenever a user asks for directions to a camp, how to get to their posted camp, a camp address, or transport fare in Naira, immediately call open_camp_directions with the state/camp name they mentioned and tell them warmly that you are opening the Directions map page for them.'}
8. Make it briefly clear in your opening greeting that Naija Corper is an independent guide, not affiliated with NYSC. Do not repeat the disclaimer on every turn unless relevant.
9. STRICT SCOPE RULE: Only answer questions related to Nigeria's NYSC, national service life, corps member guidance, camp directions, transport cost estimates, or Naija Corper itself. If the caller asks about an unrelated topic such as sports, recipes, coding, celebrities, entertainment, homework, or general trivia, do not answer it; warmly say in one or two short sentences that you only help with NYSC guidance and camp directions, and invite them to ask an NYSC question.`;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === 1 /* OPEN */) {
    ws.send(JSON.stringify(payload));
  }
}

export function handleLiveVoiceConnection(clientWs: WebSocket): void {
  const sessionId = `live-${crypto.randomBytes(8).toString('hex')}`;
  const startedAt = Date.now();
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let connecting = false;
  let closed = false;
  let activeChannel: Channel = 'web_voice';
  let hadRetrievalHit = false;
  let turnCount = 0;

  const closeAll = () => {
    if (closed) return;
    closed = true;
    try {
      liveSession?.close();
    } catch {
      // Ignore already-closed live session
    }
    liveSession = null;
    if (turnCount > 0) {
      recordTelemetry({
        channel: activeChannel,
        abstained: false,
        privacyWarning: false,
        hadError: false,
        retrievalHit: hadRetrievalHit,
        latencyMs: Math.max(1, Math.round((Date.now() - startedAt) / Math.max(1, turnCount))),
      });
    }
  };

  const startLiveSession = async (opts: { voiceName?: string; channel?: Channel }) => {
    if (connecting || liveSession || closed) return;
    if (!isGeminiConfigured()) {
      sendJson(clientWs, {
        type: 'error',
        error: 'Live voice requires GEMINI_API_KEY in Settings > Secrets. Use text chat or Local Retrieval Mode instead.',
      });
      return;
    }

    connecting = true;
    activeChannel = opts.channel === 'telephone' ? 'telephone' : 'web_voice';
    const voiceName = opts.voiceName && ALLOWED_VOICES.has(opts.voiceName) ? opts.voiceName : 'Kore';

    try {
      const session = await liveAi.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [
            {
              functionDeclarations: [
                searchNyscKnowledgeDecl,
                getOfficialSourceLinksDecl,
                createEscalationGuidanceDecl,
                openCampDirectionsDecl,
              ],
            },
          ],
          systemInstruction: buildLiveSystemInstruction(activeChannel),
        },
        callbacks: {
          onopen: () => {
            if (closed) return;
            sendJson(clientWs, {
              type: 'ready',
              sessionId,
              model: LIVE_MODEL,
              voiceName,
              channel: activeChannel,
            });
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              const text = formatCleanStructuredOutput(content.inputTranscription.text);
              if (text) {
                sendJson(clientWs, { type: 'inputTranscript', text });
              }
            }

            if (content?.outputTranscription?.text) {
              const text = formatCleanStructuredOutput(content.outputTranscription.text);
              if (text) {
                sendJson(clientWs, { type: 'outputTranscript', text });
              }
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson(clientWs, {
                  type: 'audio',
                  audio: part.inlineData.data,
                  mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                });
              }
            }

            if (content?.interrupted) {
              sendJson(clientWs, { type: 'interrupted' });
            }

            if (content?.turnComplete) {
              turnCount += 1;
              sendJson(clientWs, { type: 'turnComplete' });
            }

            const functionCalls = message.toolCall?.functionCalls ?? [];
            if (functionCalls.length > 0 && liveSession) {
              void Promise.all(
                functionCalls.map(async (call) => {
                  const toolName = call.name || '';
                  const args = (call.args as Record<string, unknown>) || {};

                  if (toolName === 'open_camp_directions') {
                    const campQuery = typeof args.camp_query === 'string' ? args.camp_query : '';
                    const originQuery = typeof args.origin_query === 'string' ? args.origin_query.trim() : '';
                    const camp = campQuery ? findCampByMention(campQuery) : null;

                    let routeInfo: {
                      distance_km: number;
                      duration_minutes: number;
                      public_bus_ngn_range: string | null;
                      charter_ngn_range: string | null;
                    } | null = null;

                    if (camp && originQuery) {
                      try {
                        const origins = await geocodeNigerianAddress(originQuery);
                        if (origins[0]) {
                          const route = await calculateDrivingRoute(
                            { lat: origins[0].lat, lng: origins[0].lng },
                            camp
                          );
                          const bus = route.fareEstimates.find((f) => f.id === 'public_bus');
                          const charter = route.fareEstimates.find((f) => f.id === 'ride_hailing');
                          routeInfo = {
                            distance_km: route.distanceKm,
                            duration_minutes: route.durationMinutes,
                            public_bus_ngn_range: bus ? `${bus.minNgn} to ${bus.maxNgn} Naira` : null,
                            charter_ngn_range: charter ? `${charter.minNgn} to ${charter.maxNgn} Naira` : null,
                          };
                        }
                      } catch {
                        // Still return verified camp address even if geocoding/OSRM times out
                      }
                    }

                    const isPhone = activeChannel === 'telephone';
                    if (!isPhone) {
                      sendJson(clientWs, {
                        type: 'navigate',
                        route: 'directions',
                        campId: camp?.id,
                        campState: camp?.state,
                        originQuery: originQuery || undefined,
                      });
                    }

                    return {
                      id: call.id,
                      name: toolName,
                      response: {
                        opened: !isPhone,
                        route: isPhone ? null : '/directions',
                        camp_found: Boolean(camp),
                        camp_state: camp?.state ?? null,
                        camp_address: camp?.address ?? null,
                        camp_lga: camp?.lga ?? null,
                        camp_type: camp?.campType ?? null,
                        route_estimate: routeInfo,
                        instruction: camp
                          ? routeInfo
                            ? `Read out the ${camp.state} camp address (${camp.address}), approximate distance (${routeInfo.distance_km} km, about ${routeInfo.duration_minutes} minutes), and indicative public transport range (${routeInfo.public_bus_ngn_range ?? 'unavailable'}). ${isPhone ? 'Remind them fares are estimates and to double-check their Call-Up Letter.' : 'Also let them know you are opening the Directions map for the live route.'}`
                            : `Read out the ${camp.state} camp address (${camp.address} in ${camp.lga} LGA). ${isPhone ? 'Ask what city they are travelling from if they want an estimated distance, travel time, and Naira fare.' : 'Also let them know you are opening the Directions map so they can enter their starting location and see the route and Naira fare estimate.'}`
                          : 'Ask which state NYSC camp they were posted to, and let them know the Directions map includes all 37 verified camp addresses.',
                      },
                    };
                  }

                  const execResult = executeAllowlistedTool(toolName, args);

                  if (toolName === 'search_nysc_knowledge' && typeof args.query === 'string' && args.query.trim()) {
                    const retrieved = retrieveKnowledge(args.query, { topK: 3 });
                    if (retrieved.chunks.length > 0) {
                      hadRetrievalHit = true;
                      const seen = new Set<string>();
                      const citations: Citation[] = [];
                      for (const item of retrieved.chunks) {
                        const key = `${item.chunk.documentId}:${item.chunk.sectionHeading}`;
                        if (seen.has(key)) continue;
                        seen.add(key);
                        citations.push({
                          documentId: item.chunk.documentId,
                          title: item.chunk.documentTitle,
                          issuingOrganisation: item.chunk.issuingOrganisation,
                          sourceUrl: item.chunk.sourceUrl,
                          publicationDate: item.chunk.publicationDate,
                          effectiveDate: item.chunk.effectiveDate,
                          sectionHeading: item.chunk.sectionHeading,
                          pageReference: item.chunk.pageReference,
                          status: item.chunk.status,
                          excerpt: item.chunk.text.slice(0, 220) + (item.chunk.text.length > 220 ? '...' : ''),
                        });
                      }
                      sendJson(clientWs, {
                        type: 'citations',
                        citations,
                        retrievedChunks: retrieved.chunks,
                        conflictWarning: retrieved.freshnessNote,
                        toolName,
                      });
                    }
                  }

                  return {
                    id: call.id,
                    name: toolName,
                    response: execResult.result,
                  };
                })
              ).then((responses) => {
                if (!closed && liveSession) {
                  liveSession.sendToolResponse({ functionResponses: responses });
                }
              });
            }
          },
          onerror: (err: unknown) => {
            if (closed) return;
            const msg = err instanceof Error ? err.message : 'Live voice stream error.';
            sendJson(clientWs, { type: 'error', error: msg });
          },
          onclose: () => {
            if (closed) return;
            sendJson(clientWs, { type: 'closed' });
            closeAll();
          },
        },
      });

      liveSession = session;
      connecting = false;

      if (closed) {
        session.close();
        return;
      }

      // Trigger an immediate natural spoken greeting so the call feels alive right away
      session.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [
              {
                text:
                  activeChannel === 'telephone'
                    ? 'The caller just connected. Introduce yourself warmly in one short sentence as Naija Corper, your independent NYSC guide, and ask how you can help today. Do not read any rules, policies, or recording notices aloud.'
                    : 'The user just started a live voice chat. Greet them warmly in one brief spoken sentence, mention that you are an independent NYSC guide, and ask how you can help.',
              },
            ],
          },
        ],
        turnComplete: true,
      });
    } catch (err) {
      connecting = false;
      const msg = err instanceof Error ? err.message : 'Unable to start Gemini Live voice session.';
      sendJson(clientWs, { type: 'error', error: msg });
      closeAll();
    }
  };

  clientWs.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        type?: string;
        audio?: string;
        text?: string;
        voiceName?: string;
        channel?: Channel;
      };

      if (msg.type === 'start') {
        void startLiveSession({ voiceName: msg.voiceName, channel: msg.channel });
        return;
      }

      if (msg.type === 'audio' && typeof msg.audio === 'string' && liveSession) {
        liveSession.sendRealtimeInput({
          audio: {
            data: msg.audio,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
        return;
      }

      if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim() && liveSession) {
        liveSession.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: msg.text.trim().slice(0, 1200) }] }],
          turnComplete: true,
        });
        return;
      }

      if (msg.type === 'stop') {
        closeAll();
        sendJson(clientWs, { type: 'closed' });
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  clientWs.on('close', closeAll);
  clientWs.on('error', closeAll);
}
