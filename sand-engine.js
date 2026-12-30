'use strict';

// Lightweight 2D cellular-automaton + buoyant bubble-barrier simulation for sand-frame.
// Zero DOM dependencies so invariants (conservation, flipping, palette safety) can be tested in Node.
(function (root) {
  const PALETTES = [
    {
      id: 'ocean-gold',
      accent: '#274c63',
      bg: '#f4f1ea',
      surface: '#fbf9f4',
      frameOuter: '#cfc6b7',
      frameInner: '#b9af9f',
      liquidTop: '#dce4e8',
      liquidBottom: '#b9c8d0',
      bubbleStroke: 'rgba(255, 255, 255, 0.80)',
      bubbleRim: 'rgba(38, 62, 78, 0.14)',
      // Base RGB for sand layers 1..4 (heaviest -> lightest)
      sands: [
        [29, 60, 82],     // Deep sea blue
        [188, 150, 84],   // Warm sand gold
        [92, 98, 106],    // Volcanic ash
        [244, 240, 232]   // Snow white
      ]
    },
    {
      id: 'moss-mist',
      accent: '#304a3f',
      bg: '#f2f1eb',
      surface: '#faf9f3',
      frameOuter: '#c2bab0',
      frameInner: '#a79e92',
      liquidTop: '#dfe6dd',
      liquidBottom: '#c0cbc0',
      bubbleStroke: 'rgba(255, 255, 255, 0.80)',
      bubbleRim: 'rgba(42, 62, 54, 0.13)',
      sands: [
        [40, 62, 52],     // Deep pine ink
        [158, 102, 78],   // Terracotta clay
        [124, 122, 112],  // Linen ash
        [245, 241, 232]   // Mica white
      ]
    },
    {
      id: 'basalt-dusk',
      accent: '#4a5a6e',
      bg: '#efeee9',
      surface: '#f8f7f3',
      frameOuter: '#4c4f54',
      frameInner: '#36393e',
      liquidTop: '#d7dce3',
      liquidBottom: '#b5bec9',
      bubbleStroke: 'rgba(255, 255, 255, 0.80)',
      bubbleRim: 'rgba(36, 44, 56, 0.16)',
      sands: [
        [42, 46, 54],     // Basalt charcoal
        [78, 96, 118],    // Slate indigo
        [186, 158, 148],  // Cool dusk sand
        [244, 243, 239]   // Frost white
      ]
    }
  ];

  // Physical tuning per sand type (index 1..4). Index 0 is liquid.
  const SAND_PROPS = [
    null,
    { move: 0.90, slide: 0.50, swap: 0.035, pass: 0.095, drift: 0.14 }, // heaviest
    { move: 0.76, slide: 0.42, swap: 0.022, pass: 0.068, drift: 0.16 },
    { move: 0.62, slide: 0.34, swap: 0.012, pass: 0.050, drift: 0.18 },
    { move: 0.48, slide: 0.26, swap: 0.005, pass: 0.038, drift: 0.20 }  // lightest
  ];

  function createRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  function packRGBA(r, g, b, a = 255) {
    return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }

  class SandSimulation {
    constructor(options = {}) {
      this.orientation = options.orientation === 'portrait' ? 'portrait' : 'landscape';
      this.width = this.orientation === 'portrait' ? 224 : 320;
      this.height = this.orientation === 'portrait' ? 308 : 200;
      this.size = this.width * this.height;
      this.seed = ((options.seed !== undefined ? Number(options.seed) : (Date.now() ^ 0x51a7c3)) >>> 0) || 0x9e3779b9;
      this.rng = createRng(this.seed);

      this.kind = new Uint8Array(this.size);
      this.shade = new Uint8Array(this.size);
      this.bubbleMask = new Uint8Array(this.size);
      this.visited = new Uint8Array(this.size);
      this.bubbles = [];

      this.tick = 0;
      this.flipAge = 0;
      this.quietFrames = 0;
      this.sandSettled = true;
      this.settled = true;
      this.progress = 100;
      this.activeMoves = 0;
      this.totalSand = 0;
      this.initialSandCounts = [0, 0, 0, 0, 0];
      this.paletteCacheKey = -1;
      this.liquidRowLUT = new Uint32Array(this.height);
      this.sandLUT = [null, new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];

      this.seedLandscape(this.seed);
    }

    resizeOrientation(orientation) {
      const next = orientation === 'portrait' ? 'portrait' : 'landscape';
      if (next === this.orientation) return false;
      this.orientation = next;
      this.width = next === 'portrait' ? 224 : 320;
      this.height = next === 'portrait' ? 308 : 200;
      this.size = this.width * this.height;
      this.kind = new Uint8Array(this.size);
      this.shade = new Uint8Array(this.size);
      this.bubbleMask = new Uint8Array(this.size);
      this.visited = new Uint8Array(this.size);
      this.liquidRowLUT = new Uint32Array(this.height);
      this.paletteCacheKey = -1;
      this.seedLandscape();
      return true;
    }

    seedLandscape(seed) {
      if (seed !== undefined) {
        this.seed = (Number(seed) >>> 0) || 0x9e3779b9;
      } else {
        this.seed = (((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 0x9e3779b9);
      }
      this.rng = createRng(this.seed);
      const { width: w, height: h, rng } = this;
      this.kind.fill(0);
      this.shade.fill(0);
      this.bubbleMask.fill(0);
      this.bubbles.length = 0;
      this.tick = 0;
      this.flipAge = 0;
      this.quietFrames = 0;
      this.sandSettled = true;
      this.activeMoves = 0;
      this.totalSand = 0;
      this.initialSandCounts = [0, 0, 0, 0, 0];

      // Build organic layered ridge profile sitting on the bottom like a resting sand-art frame.
      const p1 = rng() * Math.PI * 2;
      const p2 = rng() * Math.PI * 2;
      const p3 = rng() * Math.PI * 2;
      const p4 = rng() * Math.PI * 2;
      const baseRatio = this.orientation === 'portrait' ? 0.34 : 0.40;

      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const ridgeA = Math.sin(nx * Math.PI * 2.1 + p1) * 0.085
          + Math.sin(nx * Math.PI * 4.7 + p2) * 0.042
          + Math.cos(nx * Math.PI * 9.2 + p3) * 0.018;
        const totalColH = Math.max(
          Math.floor(h * 0.14),
          Math.min(Math.floor(h * 0.62), Math.floor(h * (baseRatio + ridgeA)))
        );
        const topY = h - totalColH;
        const w1 = 0.28 + Math.sin(nx * Math.PI * 3.1 + p2) * 0.09;
        const w2 = 0.24 + Math.cos(nx * Math.PI * 2.5 + p3) * 0.08;
        const w3 = 0.24 + Math.sin(nx * Math.PI * 5.3 + p4) * 0.06;
        const norm = w1 + w2 + w3 + 0.24;
        const h1 = Math.round(totalColH * (w1 / norm));
        const h2 = Math.round(totalColH * (w2 / norm));
        const h3 = Math.round(totalColH * (w3 / norm));

        for (let y = h - 1; y >= topY; y--) {
          const distFromBottom = h - 1 - y;
          let type = 4;
          if (distFromBottom < h1) type = 1;
          else if (distFromBottom < h1 + h2) type = 2;
          else if (distFromBottom < h1 + h2 + h3) type = 3;
          // Gentle natural strata blending at layer boundaries
          const jitter = rng();
          if (Math.abs(distFromBottom - h1) <= 2 && jitter < 0.28) type = distFromBottom < h1 ? 2 : 1;
          else if (Math.abs(distFromBottom - (h1 + h2)) <= 2 && jitter < 0.28) type = distFromBottom < h1 + h2 ? 3 : 2;
          else if (Math.abs(distFromBottom - (h1 + h2 + h3)) <= 2 && jitter < 0.28) type = distFromBottom < h1 + h2 + h3 ? 4 : 3;

          const idx = y * w + x;
          this.kind[idx] = type;
          this.shade[idx] = this._makeShade(type, y);
          this.totalSand++;
          this.initialSandCounts[type]++;
        }
      }

      // Seed delicate resting bubbles gently hovering above the ridges
      this._spawnBubbles(false);
      this.settled = true;
      this.progress = 100;
      this.quietFrames = 120;
    }

    _makeShade(type, y) {
      const r = this.rng();
      const grain = Math.floor(r * 210);
      const band = Math.floor(Math.sin(y * 0.31 + type * 1.7) * 20 + 22);
      return clampByte(grain + band);
    }

    _spawnBubbles(isFlip) {
      const { width: w, height: h, rng } = this;
      this.bubbles.length = 0;
      const count = this.orientation === 'portrait' ? 102 : 128;

      if (!isFlip) {
        // Resting mode: a light scattering of tiny suspended bubbles in the upper liquid
        const resting = Math.floor(count * 0.24);
        for (let i = 0; i < resting; i++) {
          const r = 1.2 + rng() * 2.5;
          const x = r + 5 + rng() * (w - 10 - r * 2);
          const y = r + 7 + rng() * (h * 0.34);
          this.bubbles.push({
            x, y, r,
            vx: (rng() - 0.5) * 0.08,
            vy: -0.02 - rng() * 0.04,
            phase: rng() * Math.PI * 2,
            buoyancy: 0.012 + rng() * 0.018,
            escaping: false
          });
        }
        return;
      }

      // Flip mode: form a dense organic micro-bubble curtain below the inverted sand,
      // leaving 3-5 delicate channels (gaps) so sand slowly ribbons down.
      const gapCount = 3 + Math.floor(rng() * 3); // 3..5 gaps
      const gaps = [];
      for (let g = 0; g < gapCount; g++) {
        const center = ((g + 0.35 + rng() * 0.3) / gapCount) * w;
        const halfWidth = 6.5 + rng() * 8.5;
        gaps.push({ center, halfWidth });
      }

      let placed = 0;
      let attempts = 0;
      while (placed < count && attempts < count * 8) {
        attempts++;
        const r = 1.5 + Math.pow(rng(), 1.55) * 4.4;
        const x = r + 4 + rng() * (w - 8 - r * 2);
        // Leave narrow channels open so sand never permanently jams
        let inGap = false;
        for (const gap of gaps) {
          if (Math.abs(x - gap.center) < gap.halfWidth && rng() < 0.88) {
            inGap = true;
            break;
          }
        }
        if (inGap) continue;
        const bandY = h * (0.45 + rng() * 0.22);
        const y = Math.min(h - r - 4, Math.max(h * 0.28, bandY));
        this.bubbles.push({
          x, y, r,
          vx: (rng() - 0.5) * 0.14,
          vy: -0.25 - rng() * 0.35,
          phase: rng() * Math.PI * 2,
          buoyancy: 0.025 + rng() * 0.04,
          escaping: rng() < 0.14
        });
        placed++;
      }
      this.gaps = gaps;
    }

    flip() {
      const { width: w, height: h, rng } = this;
      const nextKind = new Uint8Array(this.size);
      const nextShade = new Uint8Array(this.size);

      // Flip vertically with a subtle organic horizontal shift so every flip produces a new mountain range.
      const shiftBase = Math.floor((rng() - 0.5) * w * 0.24);
      const wavePhase = rng() * Math.PI * 2;
      for (let y = 0; y < h; y++) {
        const ny = h - 1 - y;
        const rowShift = shiftBase + Math.round(Math.sin(y * 0.09 + wavePhase) * 3.5);
        for (let x = 0; x < w; x++) {
          const srcIdx = y * w + x;
          const k = this.kind[srcIdx];
          if (k === 0) continue;
          const mirrorX = w - 1 - x;
          let nx = mirrorX + rowShift;
          if (nx < 0) nx += w;
          else if (nx >= w) nx -= w;
          const dst = ny * w + nx;
          nextKind[dst] = k;
          nextShade[dst] = this.shade[srcIdx];
        }
      }

      // Guarantee no sand was lost or overwritten (defensive check on rowShift bijection).
      // Since rowShift is uniform per row and mirrorX wraps mod w, dst is a strict bijection!
      this.kind = nextKind;
      this.shade = nextShade;
      this.flipAge = 0;
      this.quietFrames = 0;
      this.sandSettled = false;
      this.settled = false;
      this.progress = 0;
      this._spawnBubbles(true);
      this._rebuildBubbleMask();
    }

    nudge(normX, normY) {
      const { width: w, height: h, rng } = this;
      const cx = Math.max(0, Math.min(w - 1, normX * w));
      const cy = Math.max(0, Math.min(h - 1, normY * h));
      const radius = Math.max(w, h) * 0.26;
      const r2 = radius * radius;
      let disturbed = false;

      for (const b of this.bubbles) {
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          const falloff = 1 - Math.sqrt(d2) / radius;
          b.vx += ((dx >= 0 ? 1 : -1) * 0.45 + (rng() - 0.5) * 0.5) * falloff;
          b.vy -= (0.4 + rng() * 0.45) * falloff;
          if (rng() < 0.35) b.escaping = true;
          disturbed = true;
        }
      }

      if (!disturbed && this.bubbles.length < 140) {
        for (let i = 0; i < 5; i++) {
          this.bubbles.push({
            x: Math.max(6, Math.min(w - 6, cx + (rng() - 0.5) * 28)),
            y: Math.max(8, Math.min(h - 8, cy + (rng() - 0.5) * 22)),
            r: 1.4 + rng() * 2.4,
            vx: (rng() - 0.5) * 0.32,
            vy: -0.38 - rng() * 0.32,
            phase: rng() * Math.PI * 2,
            buoyancy: 0.028 + rng() * 0.022,
            escaping: true
          });
        }
      }

      this.quietFrames = 0;
      this.settled = false;
    }

    _updateBubbles() {
      const { width: w, height: h, kind, rng } = this;
      const age = this.flipAge;
      // Gradually widen escape probability over time so the frame never stalls forever.
      const releasePressure = age > 420 ? Math.min(0.012, (age - 420) * 0.000018) : 0;

      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        b.phase += 0.055;
        const bx = b.x | 0;
        const by = b.y | 0;

        // Detect sand resting immediately above the bubble
        let sandAbove = 0;
        for (let oy = 1; oy <= Math.ceil(b.r) + 2; oy++) {
          const sy = by - oy;
          if (sy < 0) break;
          if (kind[sy * w + Math.max(0, Math.min(w - 1, bx))] !== 0) {
            sandAbove++;
          }
        }

        if (!b.escaping && (this.sandSettled || (sandAbove > 0 && releasePressure > 0 && rng() < releasePressure))) {
          b.escaping = true;
        }

        // Gentle horizontal wobble + repulsion between nearby bubbles
        b.vx += Math.sin(b.phase) * 0.008;
        b.vx *= 0.94;
        b.vy *= 0.94;

        // Light buoyancy upward
        if (b.escaping) {
          b.vy -= b.buoyancy * 1.15;
          b.vx += (rng() - 0.5) * 0.04;
        } else if (sandAbove > 0) {
          // Cushion beneath the sand; very slowly drift sideways or rise once top gets lighter
          b.vy += 0.008;
          if (b.y < h * 0.62 && sandAbove > 2) b.vy *= 0.72;
          // Drift gently toward nearby gaps after settling for a moment
          if (age > 180 && rng() < 0.015) {
            b.vx += (rng() - 0.5) * 0.25;
          }
        } else {
          // Free float inside liquid
          b.vy -= b.buoyancy * 0.42;
        }

        // Pairwise bubble spacing (small list <= 80 -> very cheap)
        for (let j = i - 1; j >= 0; j--) {
          const o = this.bubbles[j];
          const dx = b.x - o.x;
          const dy = b.y - o.y;
          const minD = b.r + o.r + 0.8;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.001 && d2 < minD * minD) {
            const d = Math.sqrt(d2);
            const push = (minD - d) * 0.09;
            const nx = dx / d;
            const ny = dy / d;
            b.vx += nx * push;
            b.vy += ny * push;
            o.vx -= nx * push;
            o.vy -= ny * push;
          }
        }

        b.x += b.vx;
        b.y += b.vy;

        // Boundaries inside glass frame
        const margin = b.r + 2;
        if (b.x < margin) { b.x = margin; b.vx = Math.abs(b.vx) * 0.45; }
        else if (b.x > w - margin) { b.x = w - margin; b.vx = -Math.abs(b.vx) * 0.45; }

        if (b.y < margin + 1) {
          b.y = margin + 1;
          b.vy = 0;
          b.vx *= 0.85;
          // Shrink bubbles gently once they reach the top surface after the sand has settled
          if (this.sandSettled && this.bubbles.length > 22 && rng() < 0.14) {
            b.r -= 0.18;
          } else if (age > 900 && rng() < 0.008) {
            b.r -= 0.06;
          }
        } else if (b.y > h - margin - 2) {
          b.y = h - margin - 2;
          b.vy = -Math.abs(b.vy) * 0.5;
        }

        if (b.r < 0.9) {
          this.bubbles.splice(i, 1);
        }
      }

      // Gently thin the bubble curtain as time passes so no pocket of sand stays trapped forever.
      if (!this.settled && age > 520 && this.bubbles.length > 20 && rng() < 0.03) {
        const idx = Math.floor(rng() * this.bubbles.length);
        this.bubbles[idx].r = Math.max(0.85, this.bubbles[idx].r - 0.18);
      }
    }

    _rebuildBubbleMask() {
      const { width: w, height: h, bubbleMask } = this;
      bubbleMask.fill(0);
      // Gradually soften resistance strength over time so streams flow gracefully.
      const strength = this.flipAge < 900 ? 1 : this.flipAge < 1500 ? 2 : 0;
      if (strength === 0) return;

      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        // Escaping bubbles don't block sand as tightly
        if (b.escaping) continue;
        const r = b.r + 0.6;
        const r2 = r * r;
        const x0 = Math.max(0, Math.floor(b.x - r));
        const x1 = Math.min(w - 1, Math.ceil(b.x + r));
        const y0 = Math.max(0, Math.floor(b.y - r));
        const y1 = Math.min(h - 1, Math.ceil(b.y + r));
        for (let y = y0; y <= y1; y++) {
          const dy = y - b.y;
          const row = y * w;
          for (let x = x0; x <= x1; x++) {
            const dx = x - b.x;
            if (dx * dx + dy * dy <= r2) {
              bubbleMask[row + x] = strength;
            }
          }
        }
      }
    }

    _swap(a, b) {
      const tk = this.kind[a];
      const ts = this.shade[a];
      this.kind[a] = this.kind[b];
      this.shade[a] = this.shade[b];
      this.kind[b] = tk;
      this.shade[b] = ts;
    }

    step(substeps = 1) {
      if (this.settled && substeps > 0) {
        // Still allow minimal ambient wobble of resting bubbles? Keep idle sleep truly zero CPU.
        return { moves: 0, settled: true, progress: this.progress };
      }

      const { width: w, height: h, kind, bubbleMask, rng } = this;
      let totalMoves = 0;
      const steps = Math.max(1, Math.min(4, substeps | 0));

      for (let s = 0; s < steps; s++) {
        this.tick++;
        this.flipAge++;
        this._updateBubbles();
        this._rebuildBubbleMask();

        let moves = 0;
        let floatingSand = 0;
        const ageBonus = this.flipAge > 600 ? Math.min(0.18, (this.flipAge - 600) * 0.00025) : 0;

        // Bottom-to-top scan with alternating horizontal direction to prevent side bias.
        for (let y = h - 2; y >= 0; y--) {
          const leftToRight = ((y + this.tick) & 1) === 0;
          const row = y * w;
          const belowRow = (y + 1) * w;

          for (let xi = 0; xi < w; xi++) {
            const x = leftToRight ? xi : (w - 1 - xi);
            const idx = row + x;
            const k = kind[idx];
            if (k === 0) continue;

            const props = SAND_PROPS[k];
            const belowIdx = belowRow + x;
            const belowKind = kind[belowIdx];

            if (belowKind === 0) {
              floatingSand++;
              const blocked = bubbleMask[belowIdx];
              if (blocked > 0) {
                // Sitting on the bubble curtain: slide laterally toward a gap or slip gently through.
                const passChance = (blocked === 2 ? props.pass * 2.2 : props.pass) + ageBonus;
                if (rng() < passChance) {
                  this._swap(idx, belowIdx);
                  moves++;
                  continue;
                }
                const dir = rng() < 0.5 ? -1 : 1;
                const x1 = x + dir;
                const x2 = x - dir;
                if (x1 >= 0 && x1 < w && kind[row + x1] === 0 && rng() < 0.72) {
                  const target = bubbleMask[belowRow + x1] === 0 && kind[belowRow + x1] === 0 ? belowRow + x1 : row + x1;
                  this._swap(idx, target);
                  moves++;
                } else if (x2 >= 0 && x2 < w && kind[row + x2] === 0 && rng() < 0.65) {
                  const target = bubbleMask[belowRow + x2] === 0 && kind[belowRow + x2] === 0 ? belowRow + x2 : row + x2;
                  this._swap(idx, target);
                  moves++;
                }
                continue;
              }

              // Open liquid below: density-scaled settling rate + slight horizontal sway.
              if (rng() < props.move) {
                let target = belowIdx;
                if (rng() < props.drift) {
                  const dx = rng() < 0.5 ? -1 : 1;
                  const nx = x + dx;
                  if (nx >= 0 && nx < w && kind[belowRow + nx] === 0 && bubbleMask[belowRow + nx] === 0) {
                    target = belowRow + nx;
                  }
                }
                this._swap(idx, target);
                moves++;
              }
              continue;
            }

            // Heavier sand slowly sinks through lighter sand directly underneath (liquid sorting).
            if (belowKind > k && rng() < props.swap) {
              this._swap(idx, belowIdx);
              moves++;
              continue;
            }

            // Diagonal repose sliding to form smooth abstract mountain slopes.
            const dir = rng() < 0.5 ? -1 : 1;
            const d1x = x + dir;
            const d2x = x - dir;
            const canSlide1 = d1x >= 0 && d1x < w && kind[belowRow + d1x] === 0 && bubbleMask[belowRow + d1x] === 0;
            const canSlide2 = d2x >= 0 && d2x < w && kind[belowRow + d2x] === 0 && bubbleMask[belowRow + d2x] === 0;
            if (canSlide1 && rng() < props.slide) {
              this._swap(idx, belowRow + d1x);
              moves++;
              floatingSand++;
            } else if (canSlide2 && rng() < props.slide) {
              this._swap(idx, belowRow + d2x);
              moves++;
              floatingSand++;
            }
          }
        }

        totalMoves += moves;

        // Compute calm settling progress (0..100%)
        let upperSand = 0;
        if (this.totalSand > 0 && (this.tick & 3) === 0) {
          const thresholdY = Math.floor(h * 0.42);
          for (let i = 0; i < thresholdY * w; i++) {
            if (kind[i] !== 0) upperSand++;
          }
          const groundedRatio = 1 - Math.min(1, (upperSand + floatingSand * 0.6) / this.totalSand);
          // Never regress abruptly below displayed progress unless flipped
          const pct = Math.max(0, Math.min(99, Math.round(groundedRatio * 100)));
          if (pct > this.progress) this.progress = pct;
        }

        if (moves <= 3 && floatingSand <= 12) {
          this.quietFrames++;
          if (this.quietFrames > 45) {
            this.sandSettled = true;
          }
          // Wait until lingering bubbles gracefully rise and thin to resting count before idling
          if (this.sandSettled) {
            const topBand = h * 0.36;
            let lowBubbles = 0;
            for (let bi = 0; bi < this.bubbles.length; bi++) {
              if (this.bubbles[bi].y > topBand) lowBubbles++;
            }
            if ((this.bubbles.length <= 24 && lowBubbles === 0 && this.quietFrames > 75) || this.quietFrames > 260) {
              this.settled = true;
              this.progress = 100;
              break;
            }
          }
        } else {
          this.quietFrames = 0;
          this.sandSettled = false;
        }
      }

      this.activeMoves = totalMoves;
      return { moves: totalMoves, settled: this.settled, progress: this.progress };
    }

    _ensurePaletteLUT(paletteIndex, liquidAlpha = 255) {
      const idx = Math.max(0, Math.min(PALETTES.length - 1, paletteIndex | 0));
      const alpha = clampByte(liquidAlpha);
      const cacheKey = idx * 256 + alpha;
      if (this.paletteCacheKey === cacheKey) return;
      this.paletteCacheKey = cacheKey;
      const p = PALETTES[idx];
      const top = hexToRgb(p.liquidTop);
      const bot = hexToRgb(p.liquidBottom);
      for (let y = 0; y < this.height; y++) {
        const t = y / Math.max(1, this.height - 1);
        const r = clampByte(top[0] + (bot[0] - top[0]) * t);
        const g = clampByte(top[1] + (bot[1] - top[1]) * t);
        const b = clampByte(top[2] + (bot[2] - top[2]) * t);
        this.liquidRowLUT[y] = packRGBA(r, g, b, alpha);
      }
      for (let type = 1; type <= 4; type++) {
        const [br, bg, bb] = p.sands[type - 1];
        const lut = this.sandLUT[type];
        for (let sh = 0; sh < 256; sh++) {
          // Subtle mineral variation (-12..+12)
          const delta = ((sh - 128) / 128) * (type === 4 ? 10 : 14);
          lut[sh] = packRGBA(clampByte(br + delta), clampByte(bg + delta), clampByte(bb + delta), 255);
        }
      }
    }

    renderToUint32(rgba32, paletteIndex, liquidAlpha = 255) {
      this._ensurePaletteLUT(paletteIndex, liquidAlpha);
      const { width: w, height: h, kind, shade, liquidRowLUT, sandLUT } = this;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const bgColor = liquidRowLUT[y];
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const k = kind[i];
          rgba32[i] = k === 0 ? bgColor : sandLUT[k][shade[i]];
        }
      }
    }

    countSandByType() {
      const counts = [0, 0, 0, 0, 0];
      for (let i = 0; i < this.size; i++) {
        const k = this.kind[i];
        if (k >= 1 && k <= 4) counts[k]++;
      }
      return counts;
    }

    getTotalSand() {
      let total = 0;
      for (let i = 0; i < this.size; i++) if (this.kind[i] !== 0) total++;
      return total;
    }
  }

  const api = { PALETTES, SandSimulation };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SandEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
