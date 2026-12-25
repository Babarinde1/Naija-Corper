import { useEffect, useRef } from 'react';

interface VoiceWaveVisualizerProps {
  state: 'idle' | 'listening' | 'processing' | 'speaking' | 'muted' | 'error';
  level?: number;
  variant?: 'light' | 'dark';
}

export function VoiceWaveVisualizer({ state, level = 0, variant = 'light' }: VoiceWaveVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let phase = 0;

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const barCount = 36;
      const gap = w / (barCount + 1);
      const midY = h / 2;

      const speed =
        state === 'listening' ? 0.14 : state === 'speaking' ? 0.11 : state === 'processing' ? 0.08 : 0.02;
      if (!prefersReduced && state !== 'muted') phase += speed;

      const baseAmp =
        state === 'listening'
          ? 0.28 + levelRef.current * 0.65
          : state === 'speaking'
            ? 0.44 + Math.sin(phase * 0.7) * 0.12
            : state === 'processing'
              ? 0.24
              : state === 'muted'
                ? 0.06
                : state === 'error'
                  ? 0.08
                  : 0.09;

      for (let i = 0; i < barCount; i++) {
        const norm = i / (barCount - 1);
        const envelope = Math.sin(norm * Math.PI);
        const wave =
          state === 'muted'
            ? 0.18
            : state === 'processing'
              ? Math.sin(phase * 1.4 - norm * 7) * 0.5 + 0.5
              : Math.sin(phase + i * 0.48) * 0.5 + 0.5;
        const secondary = state === 'muted' ? 0.15 : Math.cos(phase * 0.7 - i * 0.31) * 0.5 + 0.5;
        const heightRatio = Math.max(0.08, envelope * baseAmp * (0.45 + 0.55 * (wave * 0.65 + secondary * 0.35)));
        const barH = Math.max(4, heightRatio * (h - 10));
        const x = gap * (i + 1);

        if (state === 'error') {
          ctx.fillStyle = variant === 'dark' ? 'rgba(235, 118, 118, 0.85)' : '#B93838';
        } else if (state === 'muted') {
          ctx.fillStyle = variant === 'dark' ? 'rgba(160, 178, 170, 0.28)' : 'rgba(113, 128, 120, 0.32)';
        } else if (state === 'listening') {
          ctx.fillStyle = i % 5 === 0 ? '#E6B84A' : variant === 'dark' ? '#EAF3EE' : '#16845B';
        } else if (state === 'speaking') {
          ctx.fillStyle = i % 4 === 0 ? '#E6B84A' : variant === 'dark' ? '#7CC4A5' : '#16845B';
        } else if (state === 'processing') {
          ctx.fillStyle = variant === 'dark' ? 'rgba(230, 184, 74, 0.82)' : '#946200';
        } else {
          ctx.fillStyle = variant === 'dark' ? 'rgba(234, 243, 238, 0.28)' : 'rgba(22, 132, 91, 0.22)';
        }

        ctx.beginPath();
        ctx.roundRect(x - 1.5, midY - barH / 2, 3, barH, 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [state, variant]);

  return <canvas ref={canvasRef} className="h-14 w-full" aria-label={`Audio waveform: ${state}`} />;
}
