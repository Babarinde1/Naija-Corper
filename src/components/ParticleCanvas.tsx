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
  baseVx: number;
  baseVy: number;
  radius: number;
  tone: 'primary' | 'brass' | 'soft';
  phase: number;
}

/**
 * Clear, restrained civic constellation & acoustic particle field.
 * Scales density smoothly across viewports, reacts gently to pointer proximity
 * with soft spring-back drift, and respects prefers-reduced-motion.
 */
export function ParticleCanvas({
  variant = 'light',
  density = 42,
  className = '',
  energyBoost = 1,
}: ParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -999,
    y: -999,
    active: false,
  });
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

    const createParticle = (i: number): Particle => {
      const baseVx = (Math.random() - 0.5) * 0.34;
      const baseVy = (Math.random() - 0.5) * 0.28 - 0.03;
      const tone: Particle['tone'] = i % 7 === 0 ? 'brass' : i % 2 === 0 ? 'primary' : 'soft';
      const radius =
        tone === 'brass'
          ? 2.8 + Math.random() * 0.8
          : tone === 'primary'
            ? 1.9 + Math.random() * 1.1
            : 1.45 + Math.random() * 0.7;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: baseVx,
        vy: baseVy,
        baseVx,
        baseVy,
        radius,
        tone,
        phase: Math.random() * Math.PI * 2,
      };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Keep mobile airy, tablet crisp, desktop balanced (never cluttered)
      const areaFactor = Math.min(1.35, Math.max(0.48, (width * height) / (1200 * 600)));
      const targetCount = Math.min(62, Math.max(18, Math.round(density * areaFactor)));
      particles = Array.from({ length: targetCount }, (_, i) => createParticle(i));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const handleMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: inside,
      };
    };

    const handleLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerleave', handleLeave);

    const palette =
      variant === 'dark'
        ? {
            primary: (a: number) => `rgba(218, 236, 224, ${a})`,
            brass: (a: number) => `rgba(232, 186, 86, ${a})`,
            soft: (a: number) => `rgba(146, 194, 166, ${a})`,
            haloPrimary: 'rgba(130, 212, 170, 0.16)',
            haloBrass: 'rgba(232, 186, 86, 0.22)',
            line: (a: number) => `rgba(196, 226, 208, ${a})`,
            brassLine: (a: number) => `rgba(232, 186, 86, ${a})`,
            ptrLine: (a: number) => `rgba(232, 186, 86, ${a})`,
            baseAlpha: { primary: 0.64, brass: 0.86, soft: 0.36, line: 0.26, brassLine: 0.34 },
          }
        : {
            primary: (a: number) => `rgba(18, 92, 60, ${a})`,
            brass: (a: number) => `rgba(186, 134, 38, ${a})`,
            soft: (a: number) => `rgba(64, 96, 80, ${a})`,
            haloPrimary: 'rgba(22, 132, 91, 0.13)',
            haloBrass: 'rgba(214, 162, 54, 0.18)',
            line: (a: number) => `rgba(18, 92, 60, ${a})`,
            brassLine: (a: number) => `rgba(186, 134, 38, ${a})`,
            ptrLine: (a: number) => `rgba(22, 132, 91, ${a})`,
            baseAlpha: { primary: 0.44, brass: 0.66, soft: 0.24, line: 0.19, brassLine: 0.26 },
          };

    let t = 0;
    const drawFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const speedMult = animate ? boostRef.current : 0;
      t += 0.015 * Math.max(0.5, speedMult);

      const ptr = pointerRef.current;
      const linkDist = Math.min(156, Math.max(96, width * 0.115));
      const ptrRadius = Math.min(185, Math.max(125, width * 0.14));

      // Update particle motion with smooth damping toward natural drift
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (animate) {
          // Gentle return toward base drift velocity
          p.vx += (p.baseVx * speedMult - p.vx) * 0.035;
          p.vy += (p.baseVy * speedMult - p.vy) * 0.035;

          if (ptr.active) {
            const dx = p.x - ptr.x;
            const dy = p.y - ptr.y;
            const distSq = dx * dx + dy * dy;
            const rSq = ptrRadius * ptrRadius;
            if (distSq < rSq && distSq > 9) {
              const dist = Math.sqrt(distSq);
              const influence = 1 - dist / ptrRadius;
              // Softly nudge nearby nodes outward for tactile responsiveness
              const push = influence * 0.11;
              p.vx += (dx / dist) * push;
              p.vy += (dy / dist) * push;
            }
          }

          p.x += p.vx + Math.sin(t + p.phase) * 0.07;
          p.y += p.vy + Math.cos(t * 0.85 + p.phase) * 0.05;

          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;
          if (p.y < -16) p.y = height + 16;
          if (p.y > height + 16) p.y = -16;
        }
      }

      // Draw crisp geometric constellation connections
      ctx.lineWidth = 0.95;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < linkDist * linkDist) {
            const dist = Math.sqrt(distSq);
            const fade = Math.pow(1 - dist / linkDist, 1.15);
            const isBrass = a.tone === 'brass' || b.tone === 'brass';
            const alpha = fade * (isBrass ? palette.baseAlpha.brassLine : palette.baseAlpha.line);
            ctx.strokeStyle = isBrass ? palette.brassLine(alpha) : palette.line(alpha);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw subtle responsive links to pointer when hovering/touching
      if (animate && ptr.active) {
        ctx.lineWidth = 0.9;
        for (const p of particles) {
          const dx = p.x - ptr.x;
          const dy = p.y - ptr.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < ptrRadius * ptrRadius) {
            const dist = Math.sqrt(distSq);
            const fade = (1 - dist / ptrRadius) * 0.28;
            ctx.strokeStyle = palette.ptrLine(fade);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(ptr.x, ptr.y);
            ctx.stroke();
          }
        }
      }

      // Draw clear focal nodes with soft halos
      for (const p of particles) {
        const nearPtr =
          animate && ptr.active
            ? Math.max(
                0,
                1 - Math.hypot(p.x - ptr.x, p.y - ptr.y) / ptrRadius
              )
            : 0;
        const pulse = animate ? 1 + Math.sin(t * 1.9 + p.phase) * 0.14 : 1;
        const r = p.radius * pulse * (1 + nearPtr * 0.28);

        if (p.tone === 'brass' || (p.tone === 'primary' && nearPtr > 0.2)) {
          ctx.fillStyle = p.tone === 'brass' ? palette.haloBrass : palette.haloPrimary;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 2.55, 0, Math.PI * 2);
          ctx.fill();
        }

        const boostedAlpha = Math.min(
          0.98,
          palette.baseAlpha[p.tone] + nearPtr * 0.26
        );
        ctx.fillStyle =
          p.tone === 'brass'
            ? palette.brass(boostedAlpha)
            : p.tone === 'primary'
              ? palette.primary(boostedAlpha)
              : palette.soft(boostedAlpha);

        if (p.tone === 'brass') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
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
