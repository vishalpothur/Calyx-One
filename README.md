# Calyx-One

A premium, full-screen Aurora Gradient hero section built with React, TypeScript, Tailwind CSS, and Vite.

## Features

- Multiple large blurred gradient blobs (purple, blue, cyan, pink, emerald) blended additively for a soft aurora glow
- Slow, continuous floating animation with multi-layer parallax depth
- Cursor-reactive "bloom": nearby colors brighten and expand, following the pointer with spring-based (magnetic) easing
- Soft radial light that trails the cursor
- Animated film-grain/noise overlay for texture and depth
- Glassmorphism content card centered in the hero
- 60fps `requestAnimationFrame` animation loop, GPU-accelerated transforms
- Reduced-intensity, reduced-motion fallback for touch devices and `prefers-reduced-motion`

## Getting started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
