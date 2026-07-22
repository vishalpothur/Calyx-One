import { useEffect, useMemo, useRef } from 'react';

type BlobConfig = {
  id: string;
  /** "r,g,b" */
  rgb: string;
  top: string;
  left: string;
  /** size in vmax */
  size: number;
  /** parallax strength, larger = moves more with the cursor */
  depth: number;
  floatAnim: string;
  duration: number;
  /** base gaussian blur radius in px (desktop) */
  blur: number;
  baseOpacity: number;
};

const BLOBS: BlobConfig[] = [
  {
    id: 'violet',
    rgb: '139,92,246',
    top: '16%',
    left: '10%',
    size: 46,
    depth: 0.05,
    floatAnim: 'aurora-float-a',
    duration: 26,
    blur: 110,
    baseOpacity: 0.55,
  },
  {
    id: 'blue',
    rgb: '56,132,246',
    top: '64%',
    left: '6%',
    size: 40,
    depth: 0.08,
    floatAnim: 'aurora-float-b',
    duration: 32,
    blur: 100,
    baseOpacity: 0.5,
  },
  {
    id: 'cyan',
    rgb: '34,211,238',
    top: '8%',
    left: '58%',
    size: 50,
    depth: 0.035,
    floatAnim: 'aurora-float-c',
    duration: 30,
    blur: 120,
    baseOpacity: 0.45,
  },
  {
    id: 'pink',
    rgb: '236,72,153',
    top: '58%',
    left: '60%',
    size: 44,
    depth: 0.07,
    floatAnim: 'aurora-float-d',
    duration: 24,
    blur: 105,
    baseOpacity: 0.48,
  },
  {
    id: 'emerald',
    rgb: '16,185,129',
    top: '38%',
    left: '34%',
    size: 34,
    depth: 0.1,
    floatAnim: 'aurora-float-e',
    duration: 34,
    blur: 95,
    baseOpacity: 0.4,
  },
];

const NOISE_DATA_URI =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.05 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")";

/** Critically-ish damped spring integrator, shared by cursor position and bloom energy. */
function springStep(
  pos: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): [number, number] {
  const accel = (target - pos) * stiffness - vel * damping;
  const nextVel = vel + accel * dt;
  const nextPos = pos + nextVel * dt;
  return [nextPos, nextVel];
}

export default function AuroraHero() {
  const containerRef = useRef<HTMLDivElement>(null);
  const blobRefs = useRef<(HTMLDivElement | null)[]>([]);
  const glowRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<HTMLDivElement>(null);

  const reducedBlobs = useMemo(() => BLOBS, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth < 768;

    // Intensity dial: full on desktop, gentler on touch/mobile, static on reduced-motion.
    const intensity = prefersReducedMotion ? 0 : isCoarsePointer ? 0.45 : 1;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const mouse = { x: width / 2, y: height / 2 };
    const spring = { x: width / 2, y: height / 2, vx: 0, vy: 0 };
    const energy = { value: 0, vel: 0, target: 0 };

    let lastMoveAt = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let hasPointer = false;

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
    };

    const setTargetFromClient = (clientX: number, clientY: number) => {
      mouse.x = clientX;
      mouse.y = clientY;
      lastMoveAt = performance.now();
      hasPointer = true;
      energy.target = 1;
    };

    const handlePointerMove = (e: PointerEvent) => {
      setTargetFromClient(e.clientX, e.clientY);
    };

    if (intensity > 0) {
      window.addEventListener('pointermove', handlePointerMove, {
        passive: true,
      });
      window.addEventListener('resize', handleResize);
    }

    const proximityRadius = Math.max(width, height) * 0.55;

    const tick = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 1 / 30);
      lastTime = time;

      if (intensity > 0) {
        // Cursor stops feeding energy after a short idle window -> smooth fade-out.
        if (time - lastMoveAt > 220) {
          energy.target = 0;
        }

        [spring.x, spring.vx] = springStep(
          spring.x,
          spring.vx,
          mouse.x,
          70,
          14,
          dt,
        );
        [spring.y, spring.vy] = springStep(
          spring.y,
          spring.vy,
          mouse.y,
          70,
          14,
          dt,
        );
        [energy.value, energy.vel] = springStep(
          energy.value,
          energy.vel,
          energy.target,
          40,
          12,
          dt,
        );
        energy.value = Math.min(Math.max(energy.value, 0), 1);

        const centerX = width / 2;
        const centerY = height / 2;
        const offsetX = spring.x - centerX;
        const offsetY = spring.y - centerY;

        reducedBlobs.forEach((blob, i) => {
          const el = blobRefs.current[i];
          if (!el) return;

          const blobCenterX = (parseFloat(blob.left) / 100) * width;
          const blobCenterY = (parseFloat(blob.top) / 100) * height;
          const dx = spring.x - blobCenterX;
          const dy = spring.y - blobCenterY;
          const dist = Math.hypot(dx, dy);
          const proximity = Math.max(0, 1 - dist / proximityRadius);

          const bloom =
            (proximity * 0.5 + proximity * energy.value * 0.6) * intensity;

          const parallaxX = offsetX * blob.depth * intensity;
          const parallaxY = offsetY * blob.depth * intensity;

          el.style.transform = `translate3d(${parallaxX.toFixed(2)}px, ${parallaxY.toFixed(2)}px, 0) scale(${(1 + bloom * 0.3).toFixed(3)})`;
          el.style.filter = `blur(${blob.blur}px) brightness(${(1 + bloom * 0.55).toFixed(3)}) saturate(${(1 + bloom * 0.35).toFixed(3)})`;
          el.style.opacity = `${Math.min(blob.baseOpacity + bloom * 0.4, 1).toFixed(3)}`;
        });

        if (glowRef.current) {
          const glowOpacity = hasPointer
            ? 0.22 + energy.value * 0.4
            : 0;
          glowRef.current.style.transform = `translate3d(${(spring.x - 320).toFixed(1)}px, ${(spring.y - 320).toFixed(1)}px, 0)`;
          glowRef.current.style.opacity = glowOpacity.toFixed(3);
        }

        if (lightRef.current) {
          const lightOpacity = hasPointer ? 0.08 + energy.value * 0.08 : 0;
          lightRef.current.style.transform = `translate3d(${(spring.x - 500).toFixed(1)}px, ${(spring.y - 500).toFixed(1)}px, 0)`;
          lightRef.current.style.opacity = lightOpacity.toFixed(3);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    if (intensity > 0) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
    };
  }, [reducedBlobs]);

  return (
    <div
      ref={containerRef}
      className="relative h-screen w-screen overflow-hidden bg-[#060611]"
    >
      {/* Base gradient vignette for depth and to keep edges elegant/never overexposed */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 40%, rgba(20,16,40,0.2) 0%, rgba(6,6,17,0.85) 70%, #05050d 100%)',
        }}
      />

      {/* Aurora blob layer, additive/lighten blending via mix-blend-mode: screen */}
      <div className="absolute inset-0" style={{ mixBlendMode: 'screen' }}>
        {BLOBS.map((blob, i) => (
          <div
            key={blob.id}
            ref={(el) => {
              blobRefs.current[i] = el;
            }}
            className="aurora-blob absolute rounded-full"
            style={{
              top: blob.top,
              left: blob.left,
              width: `${blob.size}vmax`,
              height: `${blob.size}vmax`,
              marginLeft: `-${blob.size / 2}vmax`,
              marginTop: `-${blob.size / 2}vmax`,
              background: `radial-gradient(circle, rgba(${blob.rgb},0.9) 0%, rgba(${blob.rgb},0.35) 45%, rgba(${blob.rgb},0) 72%)`,
              filter: `blur(${blob.blur}px)`,
              opacity: blob.baseOpacity,
              animation: `${blob.floatAnim} ${blob.duration}s ease-in-out infinite`,
              transform: 'translate3d(0,0,0)',
            }}
          />
        ))}
      </div>

      {/* Vibrant bloom that pops around the cursor, spring-eased */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute top-0 left-0 h-[640px] w-[640px] rounded-full opacity-0"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.55) 0%, rgba(180,140,255,0.35) 30%, rgba(90,200,255,0.18) 55%, rgba(0,0,0,0) 75%)',
          mixBlendMode: 'screen',
          willChange: 'transform, opacity',
        }}
      />

      {/* Subtle radial light trailing the cursor */}
      <div
        ref={lightRef}
        className="pointer-events-none absolute top-0 left-0 h-[1000px] w-[1000px] rounded-full opacity-0"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0) 60%)',
          mixBlendMode: 'soft-light',
          willChange: 'transform, opacity',
        }}
      />

      {/* Animated grain/noise overlay for cinematic texture */}
      <div
        className="aurora-grain pointer-events-none absolute inset-[-10%] opacity-[0.05]"
        style={{
          backgroundImage: NOISE_DATA_URI,
          backgroundRepeat: 'repeat',
          backgroundSize: '200px 200px',
          animation: 'grain-shift 8s steps(8) infinite',
          mixBlendMode: 'overlay',
        }}
      />

      {/* Glassmorphism content card */}
      <div className="relative z-10 flex h-full w-full items-center justify-center px-6">
        <div className="w-full max-w-xl rounded-[2rem] border border-white/15 bg-white/[0.06] p-10 text-center shadow-2xl shadow-black/40 backdrop-blur-2xl md:p-14">
          <span className="mb-6 inline-block rounded-full border border-white/15 bg-white/[0.08] px-4 py-1 text-xs font-medium tracking-wide text-white/70 uppercase">
            Calyx One
          </span>
          <h1 className="mb-4 text-4xl font-medium tracking-tight text-white md:text-5xl">
            Design that feels alive
          </h1>
          <p className="mx-auto mb-8 max-w-md text-base leading-relaxed text-white/60 md:text-lg">
            A premium, cursor-reactive aurora backdrop for products that
            deserve an unforgettable first impression.
          </p>
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              className="w-full rounded-full bg-white px-7 py-3 text-sm font-medium text-black transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] sm:w-auto"
            >
              Get Started
            </button>
            <button
              type="button"
              className="w-full rounded-full border border-white/20 bg-white/5 px-7 py-3 text-sm font-medium text-white transition-transform duration-200 hover:scale-[1.03] hover:bg-white/10 active:scale-[0.98] sm:w-auto"
            >
              Learn More
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
