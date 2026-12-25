import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ExternalLink,
  FileText,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  AgentTrace,
  Channel,
  Citation,
  ConversationMessage,
  PublicConfig,
  RetrievedChunk,
} from '../types';
import {
  computeRmsLevel,
  createRingbackPlayer,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from '../utils/liveAudio';
import { ParticleCanvas } from './ParticleCanvas';
import { RichText } from './RichText';
import { VoiceWaveVisualizer } from './VoiceWaveVisualizer';

interface AssistantViewProps {
  config: PublicConfig | null;
  initialChannel?: Channel;
  onNavigateToDirections?: (opts?: { campId?: string; originQuery?: string }) => void;
}

type VoiceState = 'idle' | 'listening' | 'processing' | 'speaking' | 'muted' | 'error';

const STARTER_PROMPTS = [
  'How does monthly biometric clearance work?',
  'What should I do if my PPA gives me a rejection letter?',
  'Give me directions to Lagos NYSC orientation camp',
  'What are the official grounds for relocation?',
  'What exact Naira federal allowance is paid right now?',
  'What documents should I bring to orientation camp?',
];

export function AssistantView({
  config,
  initialChannel = 'web_text',
  onNavigateToDirections,
}: AssistantViewProps) {
  const [channel, setChannel] = useState<Channel>(initialChannel);
  const [engineMode, setEngineMode] = useState<'gemini' | 'local_rag'>(
    config?.geminiConfigured ? 'gemini' : 'local_rag'
  );
  const [conversationId, setConversationId] = useState<string>('');
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'citations' | 'trace'>('citations');
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  // Voice pipeline state
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceSessionId, setVoiceSessionId] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [ttsSourceNote, setTtsSourceNote] = useState<string | null>(null);
  const [voiceName, setVoiceName] = useState<'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'>('Kore');
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'reconnecting' | 'connected'>('disconnected');

  // Inbound telephone simulator state
  const [callActive, setCallActive] = useState(false);
  const [callRinging, setCallRinging] = useState(false);
  const [callSid, setCallSid] = useState<string | null>(null);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [webhookPreview, setWebhookPreview] = useState<string>('');
  const [webhookLabel, setWebhookLabel] = useState<string>('Webhook Payload');
  const [showWebhook, setShowWebhook] = useState(false);

  // Real-time Gemini Live full-duplex voice state
  const [liveActive, setLiveActive] = useState(false);
  const [liveConnecting, setLiveConnecting] = useState(false);
  const [liveRinging, setLiveRinging] = useState(false);
  const [liveMicMuted, setLiveMicMuted] = useState(false);
  const [useClassicMode, setUseClassicMode] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafLevelRef = useRef<number>(0);
  const playbackRef = useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsRetryTimerRef = useRef<number | null>(null);
  const wsRetryCountRef = useRef(0);
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  // Live voice refs (avoid stale closures inside audio callbacks)
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveInputCtxRef = useRef<AudioContext | null>(null);
  const liveOutputCtxRef = useRef<AudioContext | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveRingbackRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const liveNextStartTimeRef = useRef<number>(0);
  const liveActiveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const liveUserMsgIdRef = useRef<string | null>(null);
  const liveAssistantMsgIdRef = useRef<string | null>(null);
  const liveMutedRef = useRef<boolean>(false);
  const liveAutoSpeakRef = useRef<boolean>(true);
  const liveChannelRef = useRef<Channel>('web_voice');
  const onNavigateToDirectionsRef = useRef(onNavigateToDirections);
  const navRedirectTimerRef = useRef<number | null>(null);
  const callRingTimerRef = useRef<number | null>(null);
  const callRingCtxRef = useRef<AudioContext | null>(null);
  const callAttemptIdRef = useRef(0);
  const ttsAudioCtxRef = useRef<AudioContext | null>(null);
  const ttsBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const engineInitRef = useRef(false);
  const callHandsFreeRef = useRef(false);
  const callMicMutedRef = useRef(false);
  const speechRecRef = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const sendMessageRef = useRef<((text: string, overrideChannel?: Channel) => Promise<void>) | null>(null);
  const [callMicMuted, setCallMicMuted] = useState(false);

  useEffect(() => {
    onNavigateToDirectionsRef.current = onNavigateToDirections;
  }, [onNavigateToDirections]);

  useEffect(() => {
    setChannel(initialChannel);
  }, [initialChannel]);

  useEffect(() => {
    if (!config) return;
    if (!engineInitRef.current) {
      engineInitRef.current = true;
      setEngineMode(config.geminiConfigured ? 'gemini' : 'local_rag');
      return;
    }
    if (!config.geminiConfigured) {
      setEngineMode('local_rag');
    }
  }, [config]);

  // Only scroll inside the transcript box (never the whole browser page) when a new message is added
  useEffect(() => {
    const container = transcriptScrollRef.current;
    const prevCount = prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;
    if (!container || messages.length === 0) return;

    const addedNewMessage = messages.length > prevCount;
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (addedNewMessage || (loading && distanceFromBottom < 140)) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [messages.length, loading]);

  useEffect(() => {
    if (!callActive) {
      setCallDurationSec(0);
      return;
    }
    const id = window.setInterval(() => setCallDurationSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [callActive]);

  const ensureUnlockedTtsContext = useCallback(() => {
    try {
      let ctx = ttsAudioCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioContext();
        ttsAudioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    if (ttsBufferSourceRef.current) {
      try {
        ttsBufferSourceRef.current.stop();
        ttsBufferSourceRef.current.disconnect();
      } catch {
        // Already ended
      }
      ttsBufferSourceRef.current = null;
    }
    if (playbackRef.current) {
      playbackRef.current.pause();
      playbackRef.current.src = '';
      playbackRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceState((prev) => (prev === 'speaking' ? (autoSpeak ? 'idle' : 'muted') : prev));
  }, [autoSpeak]);

  const stopAutoListen = useCallback(() => {
    if (autoListenTimerRef.current) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // Ignore
      }
      speechRecRef.current = null;
    }
  }, []);

  const stopMicrophone = useCallback(() => {
    stopAutoListen();
    cancelAnimationFrame(rafLevelRef.current);
    setMicLevel(0);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, [stopAutoListen]);

  useEffect(() => {
    liveAutoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    liveMutedRef.current = liveMicMuted;
  }, [liveMicMuted]);

  const clearLivePlaybackQueue = useCallback(() => {
    liveActiveSourcesRef.current.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Already ended
      }
    });
    liveActiveSourcesRef.current.clear();
    liveNextStartTimeRef.current = 0;
  }, []);

  const stopRingback = useCallback(() => {
    if (callRingTimerRef.current) {
      window.clearTimeout(callRingTimerRef.current);
      callRingTimerRef.current = null;
    }
    if (liveRingbackRef.current) {
      liveRingbackRef.current.stop();
      liveRingbackRef.current = null;
    }
    if (callRingCtxRef.current) {
      const ctx = callRingCtxRef.current;
      callRingCtxRef.current = null;
      window.setTimeout(() => ctx.close().catch(() => {}), 150);
    }
    setLiveRinging(false);
    setCallRinging(false);
  }, []);

  const stopLiveVoice = useCallback(() => {
    stopRingback();
    clearLivePlaybackQueue();
    if (liveProcessorRef.current) {
      liveProcessorRef.current.onaudioprocess = null;
      try {
        liveProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      liveProcessorRef.current = null;
    }
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
    }
    if (liveInputCtxRef.current) {
      liveInputCtxRef.current.close().catch(() => {});
      liveInputCtxRef.current = null;
    }
    if (liveOutputCtxRef.current) {
      liveOutputCtxRef.current.close().catch(() => {});
      liveOutputCtxRef.current = null;
    }
    if (liveWsRef.current) {
      try {
        if (liveWsRef.current.readyState === WebSocket.OPEN) {
          liveWsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        liveWsRef.current.close();
      } catch {
        // Ignore
      }
      liveWsRef.current = null;
    }
    liveUserMsgIdRef.current = null;
    liveAssistantMsgIdRef.current = null;
    setLiveActive(false);
    setLiveConnecting(false);
    setLiveRinging(false);
    setLiveMicMuted(false);
    setMicLevel(0);
    setVoiceState((prev) => (prev === 'error' ? 'error' : autoSpeak ? 'idle' : 'muted'));
  }, [autoSpeak, clearLivePlaybackQueue, stopRingback]);

  useEffect(() => {
    return () => {
      if (navRedirectTimerRef.current) window.clearTimeout(navRedirectTimerRef.current);
      if (callRingTimerRef.current) window.clearTimeout(callRingTimerRef.current);
      stopPlayback();
      stopMicrophone();
      stopLiveVoice();
      if (ttsAudioCtxRef.current) {
        ttsAudioCtxRef.current.close().catch(() => {});
        ttsAudioCtxRef.current = null;
      }
      if (wsRetryTimerRef.current) window.clearTimeout(wsRetryTimerRef.current);
      wsRef.current?.close();
    };
  }, [stopPlayback, stopMicrophone, stopLiveVoice]);

  const scheduleLivePcmChunk = useCallback((base64Audio: string) => {
    stopRingback();
    const outCtx = liveOutputCtxRef.current;
    if (!outCtx || !liveAutoSpeakRef.current) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume().catch(() => {});
    }
    const floats = pcm16Base64ToFloat32(base64Audio);
    if (floats.length === 0) return;

    const buffer = outCtx.createBuffer(1, floats.length, 24000);
    buffer.getChannelData(0).set(floats);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);

    const startAt = Math.max(outCtx.currentTime + 0.015, liveNextStartTimeRef.current);
    liveNextStartTimeRef.current = startAt + buffer.duration;
    liveActiveSourcesRef.current.add(src);
    setVoiceState('speaking');

    src.onended = () => {
      liveActiveSourcesRef.current.delete(src);
      if (liveActiveSourcesRef.current.size === 0 && liveWsRef.current?.readyState === WebSocket.OPEN) {
        setVoiceState(liveMutedRef.current ? 'muted' : 'listening');
      }
    };
    src.start(startAt);
  }, []);

  const startLiveVoice = useCallback(
    async (targetChannel: Channel) => {
      setErrorMsg(null);
      if (liveActive || liveConnecting) return;

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Microphone capture is unavailable in this browser. Please use text chat below.');
        setVoiceState('error');
        return;
      }

      stopPlayback();
      stopMicrophone();
      liveChannelRef.current = targetChannel;
      setLiveConnecting(true);
      setLiveRinging(true);
      setVoiceState('processing');
      setTtsSourceNote('Live real-time voice (gemini-4-live) · Speak naturally or interrupt anytime');

      try {
        // Prepare output AudioContext immediately inside the click gesture so ringback plays right away
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        liveOutputCtxRef.current = outputCtx;
        liveNextStartTimeRef.current = 0;
        if (outputCtx.state === 'suspended') {
          await outputCtx.resume().catch(() => {});
        }
        if (liveAutoSpeakRef.current) {
          const ringback = createRingbackPlayer(outputCtx);
          liveRingbackRef.current = ringback;
          ringback.start();
        }

        // Request mic with echo cancellation & noise suppression for natural full-duplex calls
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        liveStreamRef.current = stream;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        liveInputCtxRef.current = inputCtx;

        const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const ws = new WebSocket(`${proto}://${window.location.host}/api/v1/voice/live`);
        liveWsRef.current = ws;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'start',
              voiceName,
              channel: targetChannel,
            })
          );
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type: string;
              sessionId?: string;
              audio?: string;
              text?: string;
              error?: string;
              route?: string;
              campId?: string;
              campState?: string;
              originQuery?: string;
              citations?: Citation[];
              retrievedChunks?: RetrievedChunk[];
              conflictWarning?: string | null;
            };

            if (msg.type === 'ready') {
              if (msg.sessionId) setConversationId(msg.sessionId);
              setLiveConnecting(false);
              setLiveActive(true);
              setVoiceState('listening');
              if (targetChannel === 'telephone') {
                setCallActive(true);
                setCallSid(msg.sessionId || `live-${Date.now()}`);
                setWebhookLabel('Live Stream');
                setWebhookPreview(
                  JSON.stringify(
                    {
                      transport: 'gemini-4-live (bidirectional PCM)',
                      inputAudio: '16kHz 16-bit PCM mono',
                      outputAudio: '24kHz 16-bit PCM mono',
                      bargeIn: true,
                      groundedTools: [
                        'search_nysc_knowledge',
                        'get_official_source_links',
                        'open_camp_directions',
                        'create_escalation_guidance',
                      ],
                    },
                    null,
                    2
                  )
                );
              }

              // Start streaming 16kHz PCM mic chunks immediately
              const source = inputCtx.createMediaStreamSource(stream);
              const processor = inputCtx.createScriptProcessor(2048, 1, 1);
              liveProcessorRef.current = processor;
              source.connect(processor);
              processor.connect(inputCtx.destination);

              processor.onaudioprocess = (audioEvent) => {
                if (!liveWsRef.current || liveWsRef.current.readyState !== WebSocket.OPEN) return;
                if (liveMutedRef.current) {
                  setMicLevel(0);
                  return;
                }
                const samples = audioEvent.inputBuffer.getChannelData(0);
                setMicLevel(computeRmsLevel(samples));
                const base64 = float32ToPcm16Base64(samples);
                liveWsRef.current.send(JSON.stringify({ type: 'audio', audio: base64 }));
              };
            } else if (msg.type === 'audio' && msg.audio) {
              scheduleLivePcmChunk(msg.audio);
            } else if (msg.type === 'interrupted') {
              clearLivePlaybackQueue();
              liveAssistantMsgIdRef.current = null;
              setVoiceState(liveMutedRef.current ? 'muted' : 'listening');
            } else if (msg.type === 'inputTranscript' && msg.text) {
              const incoming = msg.text;
              setMessages((prev) => {
                const activeId = liveUserMsgIdRef.current;
                if (activeId) {
                  return prev.map((m) =>
                    m.id === activeId
                      ? { ...m, content: `${m.content} ${incoming}`.replace(/\s+/g, ' ').trim() }
                      : m
                  );
                }
                const newId = `live-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                liveUserMsgIdRef.current = newId;
                return [
                  ...prev,
                  {
                    id: newId,
                    role: 'user',
                    content: incoming,
                    channel: liveChannelRef.current,
                    createdAt: new Date().toISOString(),
                  },
                ];
              });
            } else if (msg.type === 'outputTranscript' && msg.text) {
              const incoming = msg.text;
              setMessages((prev) => {
                const activeId = liveAssistantMsgIdRef.current;
                if (activeId) {
                  return prev.map((m) =>
                    m.id === activeId
                      ? { ...m, content: `${m.content} ${incoming}`.replace(/\s+/g, ' ').trim() }
                      : m
                  );
                }
                const newId = `live-a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                liveAssistantMsgIdRef.current = newId;
                setSelectedMessageId(newId);
                return [
                  ...prev,
                  {
                    id: newId,
                    role: 'assistant',
                    content: incoming,
                    channel: liveChannelRef.current,
                    createdAt: new Date().toISOString(),
                    outcome: 'answer',
                  },
                ];
              });
            } else if (msg.type === 'citations' && msg.citations) {
              if (msg.conflictWarning) setConflictBanner(msg.conflictWarning);
              setMessages((prev) => {
                const targetId =
                  liveAssistantMsgIdRef.current ??
                  [...prev].reverse().find((m) => m.role === 'assistant')?.id;
                if (!targetId) return prev;
                setSelectedMessageId(targetId);
                return prev.map((m) =>
                  m.id === targetId
                    ? {
                        ...m,
                        citations: msg.citations,
                        retrievedChunks: msg.retrievedChunks ?? m.retrievedChunks,
                      }
                    : m
                );
              });
            } else if (msg.type === 'navigate' && msg.route === 'directions') {
              const targetCampId = msg.campId;
              const targetOrigin = msg.originQuery;
              if (navRedirectTimerRef.current) window.clearTimeout(navRedirectTimerRef.current);
              navRedirectTimerRef.current = window.setTimeout(() => {
                onNavigateToDirectionsRef.current?.({
                  campId: targetCampId,
                  originQuery: targetOrigin,
                });
              }, 2000);
            } else if (msg.type === 'turnComplete') {
              liveUserMsgIdRef.current = null;
              liveAssistantMsgIdRef.current = null;
            } else if (msg.type === 'error') {
              setErrorMsg(msg.error || 'Live voice session encountered an error.');
              setVoiceState('error');
              stopLiveVoice();
            } else if (msg.type === 'closed') {
              if (targetChannel === 'telephone') {
                setCallActive(false);
                setCallSid(null);
              }
              stopLiveVoice();
            }
          } catch {
            // Ignore malformed control frame
          }
        };

        ws.onerror = () => {
          setErrorMsg('Unable to connect to the live voice server. You can switch to Classic mode or text chat.');
          setVoiceState('error');
          stopLiveVoice();
        };

        ws.onclose = () => {
          if (liveChannelRef.current === 'telephone') {
            setCallActive(false);
            setCallSid(null);
          }
          setLiveActive(false);
          setLiveConnecting(false);
        };
      } catch {
        setErrorMsg('Microphone permission was denied. Allow microphone access or use text chat below.');
        setVoiceState('error');
        stopLiveVoice();
      }
    },
    [
      clearLivePlaybackQueue,
      liveActive,
      liveConnecting,
      scheduleLivePcmChunk,
      stopLiveVoice,
      stopMicrophone,
      stopPlayback,
      voiceName,
    ]
  );

  const toggleLiveMicMute = useCallback(() => {
    setLiveMicMuted((prev) => {
      const next = !prev;
      liveMutedRef.current = next;
      setVoiceState(next ? 'muted' : 'listening');
      return next;
    });
  }, []);

  const startAutoListenTurn = useCallback(async () => {
    if (!callHandsFreeRef.current || callMicMutedRef.current) return;
    stopAutoListen();

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        maxAlternatives: number;
        onstart: (() => void) | null;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        maxAlternatives: number;
        onstart: (() => void) | null;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    // Hands-free Path A: Web Speech API (works in Chrome/Edge even in Local Retrieval Mode with zero API key!)
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-NG';
        rec.interimResults = false;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        let gotTranscript = false;
        speechRecRef.current = rec;

        rec.onstart = () => {
          if (!callHandsFreeRef.current || callMicMutedRef.current) {
            rec.abort();
            return;
          }
          setVoiceState('listening');
        };

        rec.onresult = (ev) => {
          const text = ev.results?.[0]?.[0]?.transcript?.trim() || '';
          if (text && callHandsFreeRef.current && !callMicMutedRef.current) {
            gotTranscript = true;
            setVoiceState('processing');
            void sendMessageRef.current?.(text, 'telephone');
          }
        };

        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setErrorMsg('Microphone access was blocked. Allow microphone access or type your message below.');
            callHandsFreeRef.current = false;
          }
        };

        rec.onend = () => {
          if (speechRecRef.current === rec) speechRecRef.current = null;
          // If caller paused without speaking, gently keep listening until they speak or hang up
          if (!gotTranscript && callHandsFreeRef.current && !callMicMutedRef.current) {
            autoListenTimerRef.current = window.setTimeout(() => {
              void startAutoListenTurn();
            }, 350);
          }
        };

        rec.start();
        return;
      } catch {
        // Fall through to VAD recording if STT is available
      }
    }

    // Hands-free Path B: MediaRecorder + automatic silence detection when server STT is available
    if (config?.sttConfigured && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!callHandsFreeRef.current || callMicMutedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        let speechStarted = false;
        let lastSoundAt = Date.now();
        const startedAt = Date.now();

        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          cancelAnimationFrame(rafLevelRef.current);
          setMicLevel(0);
          if (!callHandsFreeRef.current || callMicMutedRef.current || !speechStarted) {
            if (callHandsFreeRef.current && !callMicMutedRef.current) {
              autoListenTimerRef.current = window.setTimeout(() => void startAutoListenTurn(), 300);
            }
            return;
          }
          const mimeType = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: mimeType });
          if (blob.size < 500) {
            autoListenTimerRef.current = window.setTimeout(() => void startAutoListenTurn(), 300);
            return;
          }
          setVoiceState('processing');
          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () =>
                resolve(typeof reader.result === 'string' ? reader.result.split(',')[1] || '' : '');
              reader.onerror = () => reject(new Error('Failed to encode audio.'));
              reader.readAsDataURL(blob);
            });
            const res = await api.transcribeAudio(base64, mimeType);
            if (res.transcript.trim()) {
              await sendMessageRef.current?.(res.transcript, 'telephone');
            } else if (callHandsFreeRef.current && !callMicMutedRef.current) {
              autoListenTimerRef.current = window.setTimeout(() => void startAutoListenTurn(), 300);
            }
          } catch {
            if (callHandsFreeRef.current && !callMicMutedRef.current) {
              autoListenTimerRef.current = window.setTimeout(() => void startAutoListenTurn(), 600);
            }
          }
        };

        const tick = () => {
          if (!callHandsFreeRef.current || callMicMutedRef.current || recorder.state === 'inactive') return;
          analyser.getByteFrequencyData(dataArray);
          const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
          setMicLevel(Math.min(1, avg / 90));
          const now = Date.now();
          if (avg > 15) {
            speechStarted = true;
            lastSoundAt = now;
          }
          const silenceMs = now - lastSoundAt;
          if ((speechStarted && silenceMs > 1350) || now - startedAt > 18000) {
            recorder.stop();
            stream.getTracks().forEach((t) => t.stop());
            ctx.close().catch(() => {});
            return;
          }
          rafLevelRef.current = requestAnimationFrame(tick);
        };
        recorder.start();
        setVoiceState('listening');
        tick();
      } catch {
        setErrorMsg('Microphone permission was denied. Allow mic access or type below.');
      }
    }
  }, [config?.sttConfigured, stopAutoListen]);

  const speakResponse = useCallback(
    async (text: string, opts?: { onStart?: () => void; onEnd?: () => void }) => {
      stopPlayback();
      stopAutoListen();
      let startedNotified = false;
      let endedNotified = false;
      const notifyStart = () => {
        if (startedNotified) return;
        startedNotified = true;
        opts?.onStart?.();
        setVoiceState('speaking');
      };
      const notifyEnd = (nextState: VoiceState) => {
        if (endedNotified) return;
        endedNotified = true;
        setVoiceState(nextState);
        opts?.onEnd?.();
      };

      try {
        if (config?.ttsConfigured) {
          const res = await api.speakText(text, voiceName);
          setTtsSourceNote(`Server TTS (${res.provider}, ${res.latencyMs}ms)`);

          // Decode & play through the click-unlocked Web Audio context so browsers never block playback
          const ctx = ensureUnlockedTtsContext();
          if (ctx) {
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            const binary = atob(res.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
            const src = ctx.createBufferSource();
            src.buffer = audioBuffer;
            src.connect(ctx.destination);
            ttsBufferSourceRef.current = src;
            src.onended = () => {
              if (ttsBufferSourceRef.current === src) {
                ttsBufferSourceRef.current = null;
              }
              notifyEnd(autoSpeak ? 'idle' : 'muted');
            };
            notifyStart();
            src.start(0);
            return;
          }

          const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
          playbackRef.current = audio;
          audio.onplay = notifyStart;
          audio.onended = () => notifyEnd(autoSpeak ? 'idle' : 'muted');
          audio.onerror = () => {
            notifyStart();
            notifyEnd('error');
          };
          await audio.play();
          notifyStart();
          return;
        }
      } catch {
        // Explicit disclosure when browser synthesis fallback runs
      }

      if ('speechSynthesis' in window) {
        setTtsSourceNote('Browser speech synthesis fallback (not server-side production TTS)');
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-NG';
        utter.rate = 0.98;
        utter.onstart = notifyStart;
        utter.onend = () => notifyEnd(autoSpeak ? 'idle' : 'muted');
        utter.onerror = () => {
          notifyStart();
          notifyEnd('error');
        };
        window.speechSynthesis.speak(utter);
        // Safety fallback in case a browser omits the onstart event for speechSynthesis
        window.setTimeout(notifyStart, 900);
      } else {
        notifyStart();
        setTtsSourceNote('No audio playback engine available — read transcript below.');
        notifyEnd('idle');
      }
    },
    [autoSpeak, config?.ttsConfigured, ensureUnlockedTtsContext, stopAutoListen, stopPlayback, voiceName]
  );

  const appendReply = useCallback(
    (reply: Awaited<ReturnType<typeof api.sendChat>>, replyChannel: Channel) => {
      setConversationId(reply.conversationId);
      setConflictBanner(reply.conflictWarning);
      const assistantMsg: ConversationMessage = {
        id: reply.messageId,
        role: 'assistant',
        content: reply.answer,
        channel: replyChannel,
        createdAt: new Date().toISOString(),
        outcome: reply.outcome,
        citations: reply.citations,
        retrievedChunks: reply.retrievedChunks,
        trace: reply.trace,
        followUpSuggestions: reply.followUpSuggestions,
        navigationAction: reply.navigationAction,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setSelectedMessageId(reply.messageId);
      setLoading(false);

      // Only auto-redirect the browser page for web chat & browser voice — telephone callers hear spoken camp directions instead
      if (reply.navigationAction?.route === 'directions' && replyChannel !== 'telephone') {
        const { campId, originQuery } = reply.navigationAction;
        if (navRedirectTimerRef.current) window.clearTimeout(navRedirectTimerRef.current);
        navRedirectTimerRef.current = window.setTimeout(() => {
          onNavigateToDirectionsRef.current?.({ campId, originQuery });
        }, 1200);
      }

      if (replyChannel === 'telephone') {
        const activeProvider = config?.activeTelephonyProvider ?? 'mock';
        const formattedPayload =
          activeProvider === 'twilio'
            ? `<Response>\n  <Say voice="alice">${reply.spokenSummary.replace(/[<>&]/g, '')}</Say>\n  <Gather input="speech" action="/api/v1/telephony/twilio/gather" method="POST" />\n</Response>`
            : activeProvider === 'voicebip'
              ? JSON.stringify(
                  {
                    received: true,
                    call_id: callSid || reply.conversationId,
                    response: reply.spokenSummary,
                    end_call: false,
                  },
                  null,
                  2
                )
              : JSON.stringify(
                  {
                    provider: 'mock',
                    call_id: callSid || reply.conversationId,
                    response_text: reply.spokenSummary,
                    end_call: false,
                  },
                  null,
                  2
                );
        setWebhookPreview(formattedPayload);
        setWebhookLabel(
          activeProvider === 'twilio'
            ? 'Twilio TwiML XML'
            : activeProvider === 'voicebip'
              ? 'Voicebip BYOM JSON'
              : 'Mock Sandbox JSON'
        );
      }

      if ((replyChannel === 'web_voice' || replyChannel === 'telephone') && autoSpeak) {
        void speakResponse(reply.spokenSummary, {
          onEnd: () => {
            if (replyChannel === 'telephone' && callHandsFreeRef.current && !callMicMutedRef.current) {
              autoListenTimerRef.current = window.setTimeout(() => {
                void startAutoListenTurn();
              }, 260);
            }
          },
        });
      } else {
        setVoiceState(autoSpeak ? 'idle' : 'muted');
        if (replyChannel === 'telephone' && callHandsFreeRef.current && !callMicMutedRef.current) {
          autoListenTimerRef.current = window.setTimeout(() => {
            void startAutoListenTurn();
          }, 260);
        }
      }
    },
    [autoSpeak, callSid, config?.activeTelephonyProvider, speakResponse, startAutoListenTurn]
  );

  // Connect & auto-reconnect classic scoped WebSocket only when NOT using live voice mode
  useEffect(() => {
    if (channel !== 'web_voice' || liveActive || (config?.liveVoiceAvailable && engineMode === 'gemini' && !useClassicMode)) {
      if (wsRetryTimerRef.current) window.clearTimeout(wsRetryTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
      setWsStatus('disconnected');
      return;
    }

    let cancelled = false;
    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${window.location.host}/api/v1/voice/ws`);
      ws.onopen = () => {
        wsRetryCountRef.current = 0;
        setWsStatus('connected');
      };
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as {
            type: string;
            conversationId?: string;
            payload?: Awaited<ReturnType<typeof api.sendChat>>;
            error?: string;
          };
          if (data.type === 'connected' && data.conversationId) {
            setConversationId(data.conversationId);
          } else if (data.type === 'state') {
            setVoiceState('processing');
          } else if (data.type === 'reply' && data.payload) {
            appendReply(data.payload, 'web_voice');
          } else if (data.type === 'error') {
            setErrorMsg(data.error || 'Voice channel error.');
            setLoading(false);
            setVoiceState('error');
          }
        } catch {
          // Ignore malformed control frame
        }
      };
      ws.onclose = () => {
        if (cancelled) return;
        const attempt = wsRetryCountRef.current;
        if (attempt < 4) {
          wsRetryCountRef.current += 1;
          setWsStatus('reconnecting');
          wsRetryTimerRef.current = window.setTimeout(connect, Math.min(8000, 1000 * 2 ** attempt));
        } else {
          setWsStatus('disconnected');
        }
      };
      ws.onerror = () => {
        ws.close();
      };
      wsRef.current = ws;
    };

    connect();
    return () => {
      cancelled = true;
      if (wsRetryTimerRef.current) window.clearTimeout(wsRetryTimerRef.current);
      wsRef.current?.close();
    };
  }, [channel, appendReply]);

  const sendMessage = useCallback(
    async (text: string, overrideChannel?: Channel) => {
      const clean = text.trim();
      if (!clean || loading) return;
      const activeChannel = overrideChannel ?? channel;
      setErrorMsg(null);
      setConflictBanner(null);

      const userMsg: ConversationMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: clean,
        channel: activeChannel,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setDraft('');
      setLoading(true);
      if (activeChannel === 'web_voice' || activeChannel === 'telephone') {
        setVoiceState('processing');
      }

      // If in an active live voice call, forward typed text directly into the live session
      if (liveActive && liveWsRef.current?.readyState === WebSocket.OPEN) {
        liveWsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
        setLoading(false);
        setVoiceState(liveMicMuted ? 'muted' : 'listening');
        return;
      }

      // Route Browser Voice through live scoped WebSocket when connected
      if (activeChannel === 'web_voice' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'utterance',
            message: clean,
            engineMode,
          })
        );
        return;
      }

      try {
        const historyPayload = messages.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const reply = await api.sendChat({
          conversationId: conversationId || undefined,
          channel: activeChannel,
          message: clean,
          history: historyPayload,
          engineMode,
        });
        appendReply(reply, activeChannel);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach the assistant backend.';
        setErrorMsg(msg);
        setVoiceState('error');
        setLoading(false);
        if (activeChannel === 'telephone' && autoSpeak) {
          void speakResponse('Sorry, the call agent is not available right now. Please try again shortly.');
        }
      }
    },
    [appendReply, autoSpeak, channel, conversationId, engineMode, liveActive, liveMicMuted, loading, messages, speakResponse]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  const toggleCallMicMute = useCallback(() => {
    setCallMicMuted((prev) => {
      const next = !prev;
      callMicMutedRef.current = next;
      if (next) {
        stopAutoListen();
        setVoiceState('muted');
      } else if (callHandsFreeRef.current) {
        void startAutoListenTurn();
      }
      return next;
    });
  }, [startAutoListenTurn, stopAutoListen]);

  const toggleVoiceRecording = async () => {
    setErrorMsg(null);
    if (voiceState === 'speaking') {
      stopPlayback();
      return;
    }
    if (voiceState === 'listening') {
      stopMicrophone();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone capture is unavailable in this browser. Please use the text input below.');
      setVoiceState('error');
      return;
    }

    try {
      if (!voiceSessionId) {
        const session = await api.startVoiceSession();
        setVoiceSessionId(session.sessionId);
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        setMicLevel(Math.min(1, avg / 90));
        rafLevelRef.current = requestAnimationFrame(tick);
      };
      tick();

      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 400) {
          setErrorMsg('Recording was too short or empty. Speak clearly and try again, or type below.');
          setVoiceState(autoSpeak ? 'idle' : 'muted');
          return;
        }
        setVoiceState('processing');
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const out = typeof reader.result === 'string' ? reader.result.split(',')[1] || '' : '';
              resolve(out);
            };
            reader.onerror = () => reject(new Error('Failed to encode audio.'));
            reader.readAsDataURL(blob);
          });
          const res = await api.transcribeAudio(base64, mimeType);
          if (!res.transcript.trim()) {
            setErrorMsg('No clear speech detected. Please speak closer to your microphone or type your question.');
            setVoiceState(autoSpeak ? 'idle' : 'muted');
            return;
          }
          await sendMessage(res.transcript, channel === 'telephone' ? 'telephone' : 'web_voice');
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? `${err.message} Text chat remains available below.`
              : 'Audio transcription failed. Text chat remains available below.'
          );
          setVoiceState('error');
        }
      };

      recorder.start();
      setVoiceState('listening');
    } catch {
      setErrorMsg('Microphone permission was denied. Allow microphone access in your browser or use text chat below.');
      setVoiceState('error');
    }
  };

  const handleStartCall = async () => {
    const attemptId = ++callAttemptIdRef.current;
    setErrorMsg(null);
    stopLiveVoice();
    stopPlayback();
    stopMicrophone();
    // Unlock audio playback directly inside the user click gesture so the agent's voice is always audible
    ensureUnlockedTtsContext();

    // When Gemini Live is available & selected, start a true hands-free duplex phone call:
    // ONLY ringing plays until the telephony agent picks up, introduces itself, and converses naturally.
    const canUseLive = Boolean(config?.liveVoiceAvailable && engineMode === 'gemini' && !useClassicMode);
    if (canUseLive) {
      setCallRinging(true);
      await startLiveVoice('telephone');
      return;
    }

    setCallRinging(true);
    setVoiceState('processing');

    const unavailableNotice =
      'Sorry, the call agent is not available right now. Please try again shortly or use text chat on Naija Corper.';

    const announceUnavailable = (reason?: string) => {
      setCallActive(false);
      setCallSid(null);
      setErrorMsg(reason || unavailableNotice);
      setMessages((prev) => [
        ...prev,
        {
          id: `tel-unavail-${Date.now()}`,
          role: 'assistant',
          content: unavailableNotice,
          channel: 'telephone',
          createdAt: new Date().toISOString(),
          outcome: 'abstain',
        },
      ]);
      if (autoSpeak) {
        void speakResponse(unavailableNotice, {
          onStart: () => {
            stopRingback();
          },
        });
      } else {
        stopRingback();
        setVoiceState('error');
      }
    };

    try {
      // Ring continuously with dual-tone ringback until the telephony agent picks up (or times out)
      if (autoSpeak) {
        try {
          const ringCtx = new AudioContext();
          callRingCtxRef.current = ringCtx;
          if (ringCtx.state === 'suspended') {
            await ringCtx.resume().catch(() => {});
          }
          const ringback = createRingbackPlayer(ringCtx);
          liveRingbackRef.current = ringback;
          ringback.start();
        } catch {
          // Proceed even if AudioContext is blocked
        }
      }

      const timeoutPromise = new Promise<never>((_, reject) => {
        callRingTimerRef.current = window.setTimeout(() => {
          reject(new Error('No answer — the call agent did not respond in time.'));
        }, 12000);
      });

      const minRingPromise = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 1800);
      });

      const res = (await Promise.race([
        api.startSimulatedCall() as Promise<
          Awaited<ReturnType<typeof api.startSimulatedCall>> & { webhookPreviewLabel?: string }
        >,
        timeoutPromise,
      ])) as Awaited<ReturnType<typeof api.startSimulatedCall>> & { webhookPreviewLabel?: string };

      if (callRingTimerRef.current) {
        window.clearTimeout(callRingTimerRef.current);
        callRingTimerRef.current = null;
      }

      // Let at least one natural ring sound complete before the telephony agent picks up
      await minRingPromise;
      if (callAttemptIdRef.current !== attemptId) return;

      setCallSid(res.session.callSid);
      setCallActive(true);
      callHandsFreeRef.current = true;
      callMicMutedRef.current = false;
      setCallMicMuted(false);
      setWebhookPreview(res.twimlPreview);
      setWebhookLabel(res.webhookPreviewLabel || 'Webhook Payload');

      // Warm self-introduction without reading long rules aloud
      const greetingText =
        res.greeting?.trim() ||
        'Hello! Thank you for calling Naija Corper, your independent NYSC guide. How can I help you today?';

      const greetingMsg: ConversationMessage = {
        id: `tel-greet-${Date.now()}`,
        role: 'assistant',
        content: greetingText,
        channel: 'telephone',
        createdAt: new Date().toISOString(),
        outcome: 'answer',
      };
      setMessages((prev) => [...prev, greetingMsg]);
      if (autoSpeak) {
        void speakResponse(greetingText, {
          onStart: () => {
            stopRingback();
          },
          onEnd: () => {
            if (callHandsFreeRef.current && !callMicMutedRef.current) {
              autoListenTimerRef.current = window.setTimeout(() => {
                void startAutoListenTurn();
              }, 260);
            }
          },
        });
      } else {
        stopRingback();
        void startAutoListenTurn();
      }
    } catch (err) {
      if (callAttemptIdRef.current !== attemptId) return;
      const reason =
        err instanceof Error ? err.message : 'The call agent could not be reached right now.';
      announceUnavailable(reason);
    }
  };

  const handleEndCall = async () => {
    callAttemptIdRef.current += 1;
    callHandsFreeRef.current = false;
    callMicMutedRef.current = false;
    setCallMicMuted(false);
    stopAutoListen();
    if (callRingTimerRef.current) {
      window.clearTimeout(callRingTimerRef.current);
      callRingTimerRef.current = null;
    }
    stopRingback();
    stopPlayback();
    stopMicrophone();
    if (liveActive || liveConnecting) {
      stopLiveVoice();
    } else if (callSid) {
      await api.endSimulatedCall(callSid).catch(() => {});
    }
    setCallRinging(false);
    setCallActive(false);
    setCallSid(null);
    setVoiceState(autoSpeak ? 'idle' : 'muted');
  };

  const switchChannel = (next: Channel) => {
    if (next === channel) return;
    if (channel === 'web_voice' && (liveActive || liveConnecting)) {
      stopLiveVoice();
    }
    if (channel === 'telephone' && (callActive || callRinging)) {
      void handleEndCall();
    }
    stopPlayback();
    stopMicrophone();
    setChannel(next);
  };

  const resetConversation = async () => {
    stopPlayback();
    stopMicrophone();
    stopLiveVoice();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reset' }));
    }
    if (voiceSessionId) {
      await api.endVoiceSession(voiceSessionId).catch(() => {});
      setVoiceSessionId(null);
    }
    if (callActive) {
      await handleEndCall();
    }
    setMessages([]);
    setConversationId('');
    setSelectedMessageId(null);
    setConflictBanner(null);
    setErrorMsg(null);
    setTtsSourceNote(null);
    setVoiceState(autoSpeak ? 'idle' : 'muted');
  };

  const selectedMessage =
    messages.find((m) => m.id === selectedMessageId && m.role === 'assistant') ??
    [...messages].reverse().find((m) => m.role === 'assistant');

  const citations: Citation[] = selectedMessage?.citations ?? [];
  const retrievedChunks: RetrievedChunk[] = selectedMessage?.retrievedChunks ?? [];
  const trace: AgentTrace | undefined = selectedMessage?.trace;
  const activeTel = config?.activeTelephonyProvider ?? 'mock';

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="mx-auto max-w-[1320px] px-5 py-8 md:px-10">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8E3] pb-6 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-[-0.02em] text-[#123B32]">
            Naija Corper Assistant
          </h1>
          <p className="mt-1 text-[14px] text-[#718078]">
            Independent guide grounded in public NYSC sources · Audio is never retained by default
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#EAF3EE] p-1">
            {(
              [
                { id: 'web_text', label: 'Text Chat' },
                { id: 'web_voice', label: 'Browser Voice' },
                { id: 'telephone', label: 'Inbound Call' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => switchChannel(tab.id)}
                className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  channel === tab.id ? 'bg-white text-[#123B32] shadow-xs' : 'text-[#52655C] hover:text-[#202B28]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Reasoning engine mode"
            value={engineMode}
            onChange={(e) => setEngineMode(e.target.value as 'gemini' | 'local_rag')}
            className="rounded-lg border border-[#E2E8E3] bg-white px-3 py-2 text-[13px] font-medium text-[#202B28] focus:border-[#16845B] focus:outline-none cursor-pointer"
          >
            <option value="gemini" disabled={!config?.geminiConfigured}>
              Gemini Grounded {!config?.geminiConfigured ? '(no key)' : ''}
            </option>
            <option value="local_rag">Local Retrieval Mode</option>
          </select>

          <button
            onClick={resetConversation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8E3] bg-white px-3.5 py-2 text-[13px] font-medium text-[#202B28] transition-colors hover:border-[#16845B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Session
          </button>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="flex min-h-[600px] flex-col overflow-hidden rounded-xl border border-[#E2E8E3] bg-white lg:col-span-7">
          {channel === 'web_voice' && (() => {
            const liveModeEnabled = Boolean(config?.liveVoiceAvailable && engineMode === 'gemini' && !useClassicMode);
            return (
              <div className="relative overflow-hidden border-b border-[#1E4F43] bg-[#123B32] p-6 text-[#F7F8F5]">
                <ParticleCanvas
                  variant="dark"
                  density={32}
                  energyBoost={voiceState === 'listening' || voiceState === 'speaking' ? 2.1 : voiceState === 'muted' ? 0.35 : 1}
                />
                <div className="relative flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[13px] text-[#CBE0D6]">
                      <span className="font-medium text-white">
                        {liveModeEnabled ? 'Real-Time Voice' : 'Push-to-Talk Voice'}:{' '}
                      </span>
                      <span className="capitalize">
                        {liveRinging ? 'ringing…' : liveConnecting ? 'connecting…' : voiceState}
                      </span>
                      <span className="mx-2 text-[#477366]" aria-hidden="true">·</span>
                      <span>
                        {liveModeEnabled
                          ? liveRinging
                            ? 'Ringing until assistant answers…'
                            : liveActive
                              ? 'Live (speak freely or interrupt)'
                              : 'Instant natural conversation'
                          : wsStatus === 'connected'
                            ? 'WebSocket connected'
                            : wsStatus === 'reconnecting'
                              ? 'reconnecting…'
                              : 'REST fallback'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <select
                        aria-label="Spoken voice"
                        value={voiceName}
                        onChange={(e) => setVoiceName(e.target.value as typeof voiceName)}
                        disabled={liveActive}
                        className="rounded-md border border-[#306356] bg-[#174A3E] px-2.5 py-1 text-[12px] text-[#F7F8F5] disabled:opacity-60"
                      >
                        <option value="Kore">Voice: Kore</option>
                        <option value="Puck">Voice: Puck</option>
                        <option value="Charon">Voice: Charon</option>
                        <option value="Fenrir">Voice: Fenrir</option>
                        <option value="Zephyr">Voice: Zephyr</option>
                      </select>
                      {config?.liveVoiceAvailable && engineMode === 'gemini' && (
                        <button
                          type="button"
                          onClick={() => {
                            stopLiveVoice();
                            stopPlayback();
                            stopMicrophone();
                            setUseClassicMode((v) => !v);
                          }}
                          className="text-[12px] text-[#CBE0D6] underline-offset-2 hover:text-white hover:underline cursor-pointer"
                        >
                          {useClassicMode ? 'Switch to Live' : 'Classic mode'}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (autoSpeak) {
                            stopRingback();
                            stopPlayback();
                            clearLivePlaybackQueue();
                            setAutoSpeak(false);
                            setVoiceState('muted');
                          } else {
                            setAutoSpeak(true);
                            setVoiceState(liveActive ? (liveMicMuted ? 'muted' : 'listening') : 'idle');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-[12px] text-[#DDEAE4] hover:text-white cursor-pointer"
                      >
                        {autoSpeak ? <Volume2 className="h-4 w-4 text-[#E6B84A]" /> : <VolumeX className="h-4 w-4 text-[#B7C9C0]" />}
                        {autoSpeak ? 'Audio on' : 'Muted'}
                      </button>
                    </div>
                  </div>

                  <VoiceWaveVisualizer state={voiceState} level={micLevel} variant="dark" />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {liveModeEnabled ? (
                        liveActive || liveConnecting ? (
                          <>
                            <button
                              onClick={toggleLiveMicMute}
                              disabled={liveConnecting}
                              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                liveMicMuted
                                  ? 'bg-[#E6B84A] text-[#123B32] hover:bg-[#ECC563]'
                                  : 'border border-[#3D7A69] bg-[#1A4E41] text-white hover:bg-[#226252]'
                              }`}
                            >
                              {liveMicMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                              {liveMicMuted ? 'Unmute Mic' : 'Mute Mic'}
                            </button>
                            <button
                              onClick={stopLiveVoice}
                              className="inline-flex items-center gap-2 rounded-lg bg-[#B93838] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#9E2D2D] cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <PhoneOff className="h-4 w-4" />
                              End Conversation
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => void startLiveVoice('web_voice')}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#16845B] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#1A996A] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Mic className="h-4 w-4" />
                            Start Live Conversation
                          </button>
                        )
                      ) : (
                        <button
                          onClick={toggleVoiceRecording}
                          disabled={voiceState === 'processing'}
                          className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            voiceState === 'listening'
                              ? 'bg-[#B93838] text-white hover:bg-[#9E2D2D]'
                              : voiceState === 'speaking'
                                ? 'bg-[#E6B84A] text-[#123B32] hover:bg-[#ECC563]'
                                : 'bg-[#16845B] text-white hover:bg-[#1A996A]'
                          }`}
                        >
                          {voiceState === 'listening' ? (
                            <>
                              <MicOff className="h-4 w-4" />
                              Stop &amp; Transcribe
                            </>
                          ) : voiceState === 'speaking' ? (
                            <>
                              <Square className="h-3.5 w-3.5 fill-current" />
                              Interrupt Playback
                            </>
                          ) : (
                            <>
                              <Mic className="h-4 w-4" />
                              {voiceState === 'processing' ? 'Processing…' : 'Start Speaking'}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <p className="text-[12px] text-[#B8CFC5]">
                      {liveModeEnabled
                        ? 'Talk naturally without clicking Stop · Interrupt anytime · Live captions appear below'
                        : ttsSourceNote ?? 'Classic transcribe-then-reply mode · Switch to text anytime below'}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          {channel === 'telephone' && (
            <div className="relative overflow-hidden border-b border-[#1E4F43] bg-[#123B32] p-6 text-[#F7F8F5]">
              <ParticleCanvas variant="dark" density={26} energyBoost={callActive || callRinging ? 1.8 : 0.7} />
              <div className="relative space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[13px] font-medium text-[#E6B84A]">
                      {liveActive && channel === 'telephone'
                        ? `Live Telephony Call · Provider: ${activeTel.toUpperCase()} (Real-Time Two-Way)`
                        : `Phone Line Simulator · Provider: ${activeTel.toUpperCase()} (Turn-Based)`}
                    </p>
                    <p className="mt-1 text-[14px] text-[#DDEAE4]">
                      {callRinging || liveRinging
                        ? 'Ringing… waiting for the call agent to pick up'
                        : liveConnecting
                          ? 'Connecting your call…'
                          : callActive
                            ? liveActive
                              ? `Connected (${callSid}) · ${formatDuration(callDurationSec)} · Live hands-free call`
                              : voiceState === 'listening'
                                ? `Connected (${callSid}) · ${formatDuration(callDurationSec)} · Listening — just speak naturally`
                                : `Connected (${callSid}) · ${formatDuration(callDurationSec)} · Hands-free call active`
                            : 'Rings until the agent picks up, introduces itself warmly, and converses with you.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => {
                        if (autoSpeak) {
                          stopRingback();
                          stopPlayback();
                          clearLivePlaybackQueue();
                          setAutoSpeak(false);
                          setVoiceState('muted');
                        } else {
                          ensureUnlockedTtsContext();
                          setAutoSpeak(true);
                          setVoiceState(liveActive ? (liveMicMuted ? 'muted' : 'listening') : 'idle');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#306356] bg-[#174A3E] px-3 py-2 text-[12px] text-[#DDEAE4] hover:text-white cursor-pointer"
                    >
                      {autoSpeak ? <Volume2 className="h-3.5 w-3.5 text-[#E6B84A]" /> : <VolumeX className="h-3.5 w-3.5 text-[#B7C9C0]" />}
                      {autoSpeak ? 'Speaker on' : 'Muted'}
                    </button>
                    {!callActive && !callRinging && !liveConnecting ? (
                      <button
                        onClick={() => void handleStartCall()}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#16845B] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#1B9A6B] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <PhoneCall className="h-4 w-4" />
                        Dial Inbound Call
                      </button>
                    ) : (
                      <>
                        {liveActive ? (
                          <button
                            onClick={toggleLiveMicMute}
                            disabled={liveConnecting}
                            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                              liveMicMuted
                                ? 'bg-[#E6B84A] text-[#123B32] hover:bg-[#EDC666]'
                                : 'border border-[#3D7A69] bg-[#1A4E41] text-white hover:bg-[#226252]'
                            }`}
                          >
                            {liveMicMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                            {liveMicMuted ? 'Unmute Mic' : 'Mute Mic'}
                          </button>
                        ) : (
                          callActive && (
                            <button
                              onClick={toggleCallMicMute}
                              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                                callMicMuted
                                  ? 'bg-[#E6B84A] text-[#123B32] hover:bg-[#EDC666]'
                                  : 'border border-[#3D7A69] bg-[#1A4E41] text-white hover:bg-[#226252]'
                              }`}
                            >
                              {callMicMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                              {callMicMuted ? 'Unmute Mic' : 'Mute Mic'}
                            </button>
                          )
                        )}
                        <button
                          onClick={() => void handleEndCall()}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#B93838] px-4 py-2.5 text-[13px] font-medium text-white hover:bg-[#9E2D2D] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <PhoneOff className="h-4 w-4" />
                          Hang Up
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {(callActive || callRinging || liveConnecting) && (
                  <VoiceWaveVisualizer state={callRinging || liveRinging ? 'processing' : voiceState} level={micLevel} variant="dark" />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#B8CFC5]">
                  <span>
                    {callActive
                      ? 'Audio is not recorded · Keep passwords & OTPs private · Camp directions spoken aloud'
                      : 'Independent NYSC line · Rings until answered (no long rules read aloud)'}
                  </span>
                  {webhookPreview && (
                    <button
                      onClick={() => setShowWebhook((s) => !s)}
                      className="font-medium text-[#E6B84A] hover:underline cursor-pointer"
                    >
                      {showWebhook ? `Hide ${webhookLabel}` : `Inspect ${webhookLabel}`}
                    </button>
                  )}
                </div>

                {showWebhook && webhookPreview && (
                  <pre className="overflow-x-auto rounded-lg border border-[#2C5D50] bg-[#0B241E] p-3 font-mono text-[11px] leading-relaxed text-[#CFE4DB]">
                    {webhookPreview}
                  </pre>
                )}
              </div>
            </div>
          )}

          {/* Transcript Stream */}
          <div ref={transcriptScrollRef} className="flex-1 space-y-6 overflow-y-auto p-6">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center py-6">
                <h2 className="font-display text-[22px] font-semibold text-[#123B32]">
                  Ask anything about public NYSC guidance
                </h2>
                <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-[#718078]">
                  Choose a common serving or prospective corps member question below, or type your own.
                  Do not paste passwords, OTPs, BVN, NIN, or private portal details.
                </p>
                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((q) => (
                    <button
                      key={q}
                      onClick={() => void sendMessage(q)}
                      className="civic-card-hover rounded-lg border border-[#E2E8E3] bg-[#F7F8F5] px-4 py-3 text-left text-[13.5px] leading-snug text-[#202B28] hover:bg-white cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isSelected = msg.id === selectedMessage?.id;
                return (
                  <div key={msg.id} className={`animate-fade-soft flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className="mb-1.5 flex items-center gap-2 text-[12px] text-[#718078]">
                      <span className="font-medium text-[#202B28]">{isUser ? 'You' : 'Naija Corper'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {msg.channel === 'web_voice' ? 'Browser Voice' : msg.channel === 'telephone' ? 'Telephone' : 'Text'}
                      </span>
                      {!isUser && msg.outcome && msg.outcome !== 'answer' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#946200] capitalize">{msg.outcome.replace('_', ' ')}</span>
                        </>
                      )}
                    </div>

                    <div
                      onClick={() => !isUser && setSelectedMessageId(msg.id)}
                      className={`max-w-[90%] rounded-xl px-4.5 py-3.5 ${
                        isUser
                          ? 'bg-[#16845B] text-white'
                          : `border bg-[#F7F8F5] text-[#202B28] cursor-pointer transition-colors ${
                              isSelected ? 'border-[#16845B]' : 'border-[#E2E8E3] hover:border-[#9EB5AA]'
                            }`
                      }`}
                    >
                      {isUser ? (
                        <p className="text-[15px] leading-relaxed">{msg.content}</p>
                      ) : (
                        <>
                          {msg.outcome === 'privacy_warning' && (
                            <div className="mb-2.5 flex items-center gap-2 text-[13px] font-medium text-[#B93838]">
                              <ShieldAlert className="h-4 w-4" />
                              Credential safety shield triggered
                            </div>
                          )}
                          <RichText content={msg.content} />
                          {msg.navigationAction?.route === 'directions' && (
                            <div className="mt-3.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigateToDirectionsRef.current?.({
                                    campId: msg.navigationAction?.campId,
                                    originQuery: msg.navigationAction?.originQuery,
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16845B] px-3.5 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-[#123B32] cursor-pointer"
                              >
                                <MapPin className="h-3.5 w-3.5" />
                                Open Directions Map
                                {msg.navigationAction.campState ? ` (${msg.navigationAction.campState})` : ''}
                              </button>
                            </div>
                          )}
                          {msg.citations && msg.citations.length > 0 && (
                            <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#E2E8E3] pt-2.5 text-[12px] text-[#718078]">
                              <span className="font-medium text-[#16845B]">
                                {msg.citations.length} source{msg.citations.length > 1 ? 's' : ''} cited
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {msg.trace?.latencyMetrics.totalMs ?? 0}ms
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {!isUser &&
                      msg.followUpSuggestions &&
                      msg.followUpSuggestions.length > 0 &&
                      msg.id === messages[messages.length - 1]?.id && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {msg.followUpSuggestions.map((s) => (
                            <button
                              key={s}
                              onClick={() => void sendMessage(s)}
                              className="rounded-lg border border-[#E2E8E3] bg-white px-3 py-1.5 text-[12.5px] text-[#202B28] transition-colors hover:border-[#16845B] hover:text-[#16845B] cursor-pointer"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })
            )}

            {loading && (
              <div className="flex flex-col items-start">
                <p className="mb-1.5 text-[12px] text-[#718078]">Retrieving evidence &amp; composing answer…</p>
                <div className="relative h-2 w-48 overflow-hidden rounded-full bg-[#EAF3EE]">
                  <div className="animate-sweep h-full w-20 rounded-full bg-[#16845B]" />
                </div>
              </div>
            )}

            {conflictBanner && (
              <div className="flex items-start gap-2.5 rounded-lg border border-[#E8D09A] bg-[#FCF7EC] px-4 py-3 text-[13px] text-[#946200]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#946200]" />
                <span>{conflictBanner}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-[#E4BEBE] bg-[#FDF3F3] px-4 py-3 text-[13px] text-[#B93838]">
                {errorMsg}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draft);
            }}
            className="border-t border-[#E2E8E3] bg-[#F7F8F5] p-4"
          >
            <div className="flex items-end gap-2.5">
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(draft);
                  }
                }}
                placeholder={
                  channel === 'telephone'
                    ? callActive
                      ? 'Type or speak what the caller asks…'
                      : 'Dial the inbound test call first, or type a question directly…'
                    : 'Ask about NYSC clearance, camp, CDS, PPA, relocation, leave, or certificates…'
                }
                className="flex-1 resize-none rounded-lg border border-[#E2E8E3] bg-white px-4 py-2.5 text-[14.5px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !draft.trim()}
                aria-label="Send question"
                className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg bg-[#16845B] text-white transition-colors hover:bg-[#123B32] disabled:opacity-40 cursor-pointer"
              >
                <ArrowUp className="h-4.5 w-4.5" />
              </button>
            </div>
          </form>
        </div>

        {/* Right: Citations & Agent Graph Trace */}
        <aside className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8E3] bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E2E8E3] px-5 py-3.5">
            <div className="flex items-center gap-1 rounded-lg bg-[#EAF3EE] p-1">
              <button
                onClick={() => setInspectorTab('citations')}
                className={`rounded-md px-3 py-1 text-[12.5px] font-medium transition-colors cursor-pointer ${
                  inspectorTab === 'citations' ? 'bg-white text-[#123B32]' : 'text-[#52655C] hover:text-[#202B28]'
                }`}
              >
                Sources &amp; Evidence ({citations.length})
              </button>
              <button
                onClick={() => setInspectorTab('trace')}
                className={`rounded-md px-3 py-1 text-[12.5px] font-medium transition-colors cursor-pointer ${
                  inspectorTab === 'trace' ? 'bg-white text-[#123B32]' : 'text-[#52655C] hover:text-[#202B28]'
                }`}
              >
                Agent Trace
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {inspectorTab === 'citations' ? (
              citations.length === 0 ? (
                <div className="py-10 text-center">
                  <FileText className="mx-auto h-6 w-6 text-[#96A59D]" />
                  <p className="mt-3 text-[14px] font-medium text-[#202B28]">No citations selected yet</p>
                  <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-[#718078]">
                    Ask a policy or procedure question to inspect the exact supporting passages, source
                    freshness status, and official links.
                  </p>
                </div>
              ) : (
                <div className="space-y-5 divide-y divide-[#E2E8E3]">
                  {citations.map((c, idx) => (
                    <div key={`${c.documentId}-${idx}`} className={idx > 0 ? 'pt-5' : ''}>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[14.5px] font-semibold leading-snug text-[#123B32]">{c.title}</h3>
                        <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#718078]">
                          {c.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#718078]">
                        {c.issuingOrganisation}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {c.sectionHeading}
                      </p>
                      <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#2F3E3A]">{c.excerpt}</p>
                      <a
                        href={c.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-[#16845B] hover:underline"
                      >
                        Verify on {new URL(c.sourceUrl).hostname}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}

                  {retrievedChunks.length > 0 && (
                    <div className="pt-5">
                      <p className="text-[12px] font-medium text-[#718078]">Hybrid retrieval scores</p>
                      <div className="mt-2.5 space-y-2">
                        {retrievedChunks.map((rc) => (
                          <div
                            key={rc.chunk.id}
                            className="flex items-center justify-between text-[12px] text-[#2F3E3A]"
                          >
                            <span className="truncate pr-3">{rc.chunk.sectionHeading}</span>
                            <span className="shrink-0 font-mono tabular-nums text-[#16845B]">
                              {rc.score.toFixed(2)} (bm25 {rc.bm25Score.toFixed(2)} / vec {rc.vectorScore.toFixed(2)})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : !trace ? (
              <p className="py-10 text-center text-[13.5px] text-[#718078]">
                Send a question to inspect the shared agent workflow trace, allowlisted tools, and latency breakdown.
              </p>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 border-b border-[#E2E8E3] pb-4 text-[13px]">
                  <div>
                    <p className="text-[#718078]">Intent</p>
                    <p className="mt-0.5 font-mono text-[12.5px] text-[#123B32]">{trace.intent}</p>
                  </div>
                  <div>
                    <p className="text-[#718078]">Evidence</p>
                    <p className="mt-0.5 font-mono text-[12.5px] text-[#123B32]">{trace.evidenceSufficiency}</p>
                  </div>
                  <div>
                    <p className="text-[#718078]">Engine</p>
                    <p className="mt-0.5 font-mono text-[12.5px] text-[#123B32]">{trace.modelName}</p>
                  </div>
                  <div>
                    <p className="text-[#718078]">Total Latency</p>
                    <p className="mt-0.5 font-mono text-[12.5px] tabular-nums text-[#123B32]">
                      {trace.latencyMetrics.totalMs} ms
                    </p>
                  </div>
                </div>

                {trace.abstentionReason && (
                  <div className="rounded-lg border border-[#E8D09A] bg-[#FCF7EC] px-3.5 py-2.5 text-[12.5px] text-[#946200]">
                    <span className="font-medium">Abstention / policy note: </span>
                    {trace.abstentionReason}
                  </div>
                )}

                <div>
                  <h3 className="text-[12.5px] font-semibold text-[#202B28]">Workflow nodes executed</h3>
                  <ol className="mt-2.5 space-y-2.5">
                    {trace.steps.map((st, idx) => (
                      <li key={idx} className="flex items-start justify-between gap-3 text-[12.5px]">
                        <div>
                          <p className="font-mono font-medium text-[#16845B]">{st.node}</p>
                          <p className="mt-0.5 text-[#718078]">{st.detail}</p>
                        </div>
                        <span className="shrink-0 font-mono tabular-nums text-[#718078]">{st.durationMs}ms</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {trace.toolCalls.length > 0 && (
                  <div className="border-t border-[#E2E8E3] pt-4">
                    <h3 className="text-[12.5px] font-semibold text-[#202B28]">Allowlisted tools invoked</h3>
                    <div className="mt-2.5 space-y-3">
                      {trace.toolCalls.map((tc, idx) => (
                        <div key={idx} className="text-[12.5px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-medium text-[#123B32]">{tc.name}</span>
                            <span className="font-mono text-[11.5px] text-[#718078]">{tc.status}</span>
                          </div>
                          <p className="mt-0.5 text-[#718078]">{tc.outputSummary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-[#E2E8E3] bg-[#F7F8F5] px-5 py-3 text-[11.5px] leading-relaxed text-[#718078]">
            Independent project — not endorsed by or connected to NYSC portals.
          </div>
        </aside>
      </div>
    </div>
  );
}
