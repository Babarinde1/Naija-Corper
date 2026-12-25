import { useEffect, useRef } from 'react';

interface ParticleCanvasProps {
  variant?: 'light' | 'dark';
  density?: number;
  className?: string;
  energyBoost?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tone: 'primary' | 'brass' | 'soft';
  phase: number;
}

/**
 * Restrained civic constellation & acoustic particle field.
 * Drifts smoothly on compositor-friendly canvas, reacts subtly to cursor proximity,
 * and respects prefers-reduced-motion.
 */
export function ParticleCanvas({
  variant = 'light',
  density = 46,
  className = '',
  energyBoost = 1,
}: ParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: -999, y: -999, active: false });
  const boostRef = useRef(energyBoost);
  boostRef.current = energyBoost;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles: Particle[] = [];
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const areaFactor = Math.min(1.4, Math.max(0.55, (width * height) / (1280 * 640)));
      const targetCount = Math.round(density * areaFactor);
      particles = Array.from({ length: targetCount }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.22 - 0.04,
        radius: i % 7 === 0 ? 2.4 : 1.15 + Math.random() * 1.1,
        tone: i % 9 === 0 ? 'brass' : i % 3 === 0 ? 'primary' : 'soft',
        phase: Math.random() * Math.PI * 2,
      }));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const handleMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active:
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom,
      };
    };

    const handleLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerleave', handleLeave);

    const colors =
      variant === 'dark'
        ? {
            primary: 'rgba(214, 229, 218, 0.42)',
            brass: 'rgba(212, 162, 76, 0.62)',
            soft: 'rgba(130, 174, 148, 0.24)',
            line: (alpha: number) => `rgba(184, 212, 193, ${alpha * 0.16})`,
            brassLine: (alpha: number) => `rgba(212, 162, 76, ${alpha * 0.22})`,
          }
        : {
            primary: 'rgba(19, 93, 59, 0.26)',
            brass: 'rgba(184, 130, 40, 0.42)',
            soft: 'rgba(75, 93, 82, 0.14)',
            line: (alpha: number) => `rgba(19, 93, 59, ${alpha * 0.11})`,
            brassLine: (alpha: number) => `rgba(184, 130, 40, ${alpha * 0.15})`,
          };

    let t = 0;
    const drawFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const speedMult = animate ? boostRef.current : 0;
      t += 0.014 * speedMult;

      const ptr = pointerRef.current;
      const linkDist = Math.min(138, Math.max(90, width * 0.095));

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (animate) {
          p.x += p.vx * speedMult + Math.sin(t + p.phase) * 0.08;
          p.y += p.vy * speedMult + Math.cos(t * 0.8 + p.phase) * 0.05;

          if (ptr.active) {
            const dx = p.x - ptr.x;
            const dy = p.y - ptr.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 15000 && distSq > 4) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / 122) * 0.42;
              p.x += (dx / dist) * force;
              p.y += (dy / dist) * force;
            }
          }

          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;
          if (p.y < -12) p.y = height + 12;
          if (p.y > height + 12) p.y = -12;
        }
      }

      // Draw fine geometric connections
      ctx.lineWidth = 0.8;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < linkDist) {
            const alpha = 1 - dist / linkDist;
            ctx.strokeStyle = a.tone === 'brass' || b.tone === 'brass' ? colors.brassLine(alpha) : colors.line(alpha);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw particles (subtle diamonds for brass focal nodes, crisp circles for emerald/sage)
      for (const p of particles) {
        const pulse = animate ? 1 + Math.sin(t * 2 + p.phase) * 0.16 : 1;
        const r = p.radius * pulse;
        ctx.fillStyle = p.tone === 'brass' ? colors.brass : p.tone === 'primary' ? colors.primary : colors.soft;
        if (p.tone === 'brass') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-r, -r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    if (prefersReduced) {
      drawFrame(false);
    } else {
      const loop = () => {
        drawFrame(true);
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerleave', handleLeave);
    };
  }, [variant, density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
