interface Palette {
  body: string;
  belly: string;
  fin: string;
  accent: string;
  spot?: string;
}

const PALETTES: Palette[] = [
  { body: "#ff9f5a", belly: "#ffe4c4", fin: "#ff7a3c", accent: "#ffc28f" },
  { body: "#ff8fa3", belly: "#ffe0e7", fin: "#ff6c8a", accent: "#ffb6c5" },
  { body: "#ffd166", belly: "#fff3cf", fin: "#f2b33d", accent: "#ffe29a" },
  { body: "#6fd0e2", belly: "#dcf8fc", fin: "#3fb1c9", accent: "#a4e8f1" },
  { body: "#b5a3ee", belly: "#eee8ff", fin: "#927cdb", accent: "#d1c5f9" },
  {
    body: "#fdf4e5",
    belly: "#ffffff",
    fin: "#ffb26b",
    accent: "#ffd9b3",
    spot: "#ff9f5a",
  },
  { body: "#7fd9b1", belly: "#e2f9ef", fin: "#58c391", accent: "#ace9d0" },
];

const MAX_FISH = 12;
const INITIAL_FISH = 6;

interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  baseSpeed: number;
  phase: number;
  targetX: number;
  targetY: number;
  targetTimer: number;
  facing: 1 | -1;
  palette: Palette;
  eatTimer: number;
  spawnScale: number;
}

interface Bubble {
  baseXRatio: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  amp: number;
  alpha: number;
}

interface Pellet {
  x: number;
  y: number;
  vy: number;
  phase: number;
  r: number;
  age: number;
  maxAge: number;
  dead: boolean;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  maxR: number;
}

interface Heart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

interface Seaweed {
  baseXRatio: number;
  heightRatio: number;
  phase: number;
  width: number;
  color: string;
  leafColor: string;
}

interface Pebble {
  xRatio: number;
  depthRatio: number;
  rx: number;
  ry: number;
  rotation: number;
  color: string;
}

interface Speck {
  xRatio: number;
  yRatio: number;
  r: number;
  alpha: number;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a !== undefined && b !== undefined) {
      copy[i] = b;
      copy[j] = a;
    }
  }
  return copy;
}

function fishBodyPath(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.beginPath();
  ctx.moveTo(s * 0.92, 0);
  ctx.bezierCurveTo(s * 0.68, -s * 0.5, -s * 0.12, -s * 0.56, -s * 0.62, -s * 0.06);
  ctx.quadraticCurveTo(-s * 0.68, 0, -s * 0.62, s * 0.06);
  ctx.bezierCurveTo(-s * 0.12, s * 0.56, s * 0.68, s * 0.5, s * 0.92, 0);
  ctx.closePath();
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.42);
  ctx.bezierCurveTo(-size * 1.02, -size * 0.22, -size * 0.58, -size * 0.98, 0, -size * 0.38);
  ctx.bezierCurveTo(size * 0.58, -size * 0.98, size * 1.02, -size * 0.22, 0, size * 0.42);
  ctx.fill();
  ctx.restore();
}

export class Aquarium {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 800;
  private height = 600;
  private sandHeight = 90;
  private sandLine = 510;
  private fishMinX = 40;
  private fishMaxX = 760;
  private fishMinY = 60;
  private fishMaxY = 490;
  private time = 0;
  private lastTimestamp = 0;
  private raf = 0;
  private readonly reduceMotion: boolean;
  private resizeObserver?: ResizeObserver;

  private readonly fishes: Fish[] = [];
  private readonly bubbles: Bubble[] = [];
  private pellets: Pellet[] = [];
  private ripples: Ripple[] = [];
  private hearts: Heart[] = [];
  private seaweed: Seaweed[] = [];
  private pebbles: Pebble[] = [];
  private specks: Speck[] = [];

  private waterGradient: CanvasGradient | null = null;
  private sandGradient: CanvasGradient | null = null;
  private rayGradient: CanvasGradient | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable");
    this.ctx = ctx;
    this.reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.resize();
    this.createScene();
    this.bindEvents();

    this.lastTimestamp = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  feed(): void {
    for (let i = 0; i < 8; i++) {
      const x = this.width * rand(0.28, 0.72) + rand(-24, 24);
      const y = rand(14, 36);
      this.addPellet(x, y);
    }
    this.addRipple(this.width * 0.5, 14, 100, 1.1);
  }

  addFish(): boolean {
    if (this.fishes.length >= MAX_FISH) return false;
    const palette =
      PALETTES[Math.floor(Math.random() * PALETTES.length)] ?? PALETTES[0]!;
    const fish = this.createFish(undefined, undefined, palette);
    fish.spawnScale = 0.15;
    this.fishes.push(fish);
    this.spawnHearts(fish.x, fish.y - fish.size * 0.2, 3);
    return true;
  }

  canAddFish(): boolean {
    return this.fishes.length < MAX_FISH;
  }

  private bindEvents(): void {
    this.canvas.addEventListener("pointerdown", (event) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = ((event.clientX - rect.left) / rect.width) * this.width;
      const y = ((event.clientY - rect.top) / rect.height) * this.height;
      const targetX = clamp(x, 18, this.width - 18);
      const targetY = clamp(y, 14, this.sandLine - 16);
      this.addPellet(targetX, targetY);
      this.addRipple(targetX, targetY, 46, 0.8);
    });

    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (this.raf) {
          cancelAnimationFrame(this.raf);
          this.raf = 0;
        }
      } else if (!this.raf) {
        this.lastTimestamp = performance.now();
        this.raf = requestAnimationFrame(this.loop);
      }
    });
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || window.innerWidth || 800));
    const height = Math.max(240, Math.floor(rect.height || window.innerHeight || 600));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    this.width = width;
    this.height = height;
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.sandHeight = clamp(height * 0.14, 64, 130);
    this.sandLine = height - this.sandHeight;
    this.fishMinX = Math.max(18, width * 0.04);
    this.fishMaxX = width - Math.max(18, width * 0.04);
    this.fishMinY = Math.max(44, height * 0.09);
    this.fishMaxY = this.sandLine - Math.max(18, height * 0.03);

    const water = this.ctx.createLinearGradient(0, 0, 0, height);
    water.addColorStop(0, "#d8f8f5");
    water.addColorStop(0.28, "#a8e8e9");
    water.addColorStop(0.65, "#65c6d6");
    water.addColorStop(1, "#3a9cb6");
    this.waterGradient = water;

    const sand = this.ctx.createLinearGradient(0, this.sandLine - 12, 0, height);
    sand.addColorStop(0, "#f8e9c9");
    sand.addColorStop(1, "#d7bb8c");
    this.sandGradient = sand;

    const ray = this.ctx.createLinearGradient(0, 0, 0, height * 0.82);
    ray.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    ray.addColorStop(0.55, "rgba(255, 255, 255, 0.06)");
    ray.addColorStop(1, "rgba(255, 255, 255, 0)");
    this.rayGradient = ray;

    this.generateDecor();

    for (const fish of this.fishes) {
      fish.x = clamp(fish.x, this.fishMinX, this.fishMaxX);
      fish.y = clamp(fish.y, this.fishMinY, this.fishMaxY);
      fish.targetX = clamp(fish.targetX, this.fishMinX, this.fishMaxX);
      fish.targetY = clamp(fish.targetY, this.fishMinY, this.fishMaxY);
    }
    for (const bubble of this.bubbles) {
      if (bubble.y > height - 8) bubble.y = rand(40, Math.max(60, height - 20));
    }
  }

  private generateDecor(): void {
    const rng = seededRandom(20261223);
    const seaweedColors: Array<[string, string]> = [
      ["#3f9e78", "#78d2a5"],
      ["#4bab82", "#86dcae"],
      ["#369171", "#6cc79a"],
      ["#58b88b", "#96e3ba"],
    ];
    const stalkRatios = [0.075, 0.125, 0.185, 0.25, 0.755, 0.82, 0.885, 0.94];
    this.seaweed = stalkRatios.map((ratio) => {
      const pick =
        seaweedColors[Math.floor(rng() * seaweedColors.length)] ??
        seaweedColors[0]!;
      return {
        baseXRatio: ratio + (rng() - 0.5) * 0.02,
        heightRatio: 0.17 + rng() * 0.19,
        phase: rng() * Math.PI * 2,
        width: 6 + rng() * 4.5,
        color: pick[0],
        leafColor: pick[1],
      };
    });

    const pebbleColors = ["#b8b3a4", "#d8c7a9", "#9fb4b4", "#e7d7bd", "#c4a98e"];
    this.pebbles = Array.from({ length: 8 }, () => {
      const rx = 9 + rng() * 17;
      return {
        xRatio: 0.03 + rng() * 0.94,
        depthRatio: 0.22 + rng() * 0.52,
        rx,
        ry: rx * (0.5 + rng() * 0.15),
        rotation: (rng() - 0.5) * 0.3,
        color: pebbleColors[Math.floor(rng() * pebbleColors.length)] ?? "#d8c7a9",
      };
    }).sort((a, b) => a.xRatio - b.xRatio);

    this.specks = Array.from({ length: 90 }, () => ({
      xRatio: rng(),
      yRatio: rng(),
      r: 0.8 + rng() * 1.5,
      alpha: 0.12 + rng() * 0.24,
    }));
  }

  private createScene(): void {
    for (let i = 0; i < 26; i++) {
      this.bubbles.push({
        baseXRatio: Math.random(),
        y: rand(30, this.height),
        r: rand(2, 5.5),
        speed: rand(16, 38),
        phase: rand(0, Math.PI * 2),
        amp: rand(5, 16),
        alpha: rand(0.32, 0.68),
      });
    }

    const palettes = shuffled(PALETTES);
    for (let i = 0; i < INITIAL_FISH; i++) {
      const palette = palettes[i % palettes.length] ?? PALETTES[0]!;
      this.fishes.push(this.createFish(undefined, undefined, palette));
    }
  }

  private createFish(
    x: number | undefined,
    y: number | undefined,
    palette: Palette
  ): Fish {
    const size = rand(23, 36) * clamp(Math.min(this.width, this.height) / 620, 0.82, 1.18);
    const fish: Fish = {
      x: x ?? rand(this.fishMinX + 20, this.fishMaxX - 20),
      y: y ?? rand(this.fishMinY + 10, this.fishMaxY - 10),
      vx: rand(-10, 10),
      vy: rand(-5, 5),
      size,
      baseSpeed: rand(34, 54),
      phase: rand(0, Math.PI * 2),
      targetX: 0,
      targetY: 0,
      targetTimer: 0,
      facing: Math.random() < 0.5 ? -1 : 1,
      palette,
      eatTimer: 0,
      spawnScale: 1,
    };
    this.pickTarget(fish);
    return fish;
  }

  private pickTarget(fish: Fish): void {
    fish.targetX = rand(this.fishMinX + 10, this.fishMaxX - 10);
    fish.targetY = rand(this.fishMinY + 8, this.fishMaxY - 8);
    fish.targetTimer = rand(3.2, 7.5);
  }

  private addPellet(x: number, y: number): void {
    this.pellets.push({
      x,
      y,
      vy: rand(22, 36),
      phase: rand(0, Math.PI * 2),
      r: rand(2.3, 3.4),
      age: 0,
      maxAge: rand(18, 26),
      dead: false,
    });
    if (this.pellets.length > 80) {
      this.pellets.splice(0, this.pellets.length - 80);
    }
  }

  private addRipple(x: number, y: number, maxR = 50, life = 0.9): void {
    this.ripples.push({ x, y, age: 0, life, maxR });
  }

  private spawnHearts(x: number, y: number, count = 3): void {
    const colors = ["#ffd6e0", "#fff4e6", "#ffe9b8"];
    for (let i = 0; i < count; i++) {
      const angle = rand(-2.5, -0.65);
      const speed = rand(12, 28);
      this.hearts.push({
        x,
        y,
        vx: Math.cos(angle) * speed * 0.65,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: rand(0.8, 1.4),
        size: rand(3.2, 5.6),
        color: colors[Math.floor(Math.random() * colors.length)] ?? "#fff4e6",
      });
    }
  }

  private loop = (now: number): void => {
    if (!this.raf && document.hidden) return;
    const dt = clamp((now - this.lastTimestamp) / 1000, 0, 0.05);
    this.lastTimestamp = now;
    this.update(dt * (this.reduceMotion ? 0.45 : 1));
    this.draw();
    if (!document.hidden) {
      this.raf = requestAnimationFrame(this.loop);
    } else {
      this.raf = 0;
    }
  };

  private update(dt: number): void {
    this.time += dt;

    for (const bubble of this.bubbles) {
      bubble.y -= bubble.speed * dt;
      if (bubble.y < -12) {
        bubble.y = this.height + rand(4, 40);
        bubble.baseXRatio = Math.random();
      }
    }

    for (const pellet of this.pellets) {
      pellet.age += dt;
      pellet.y += pellet.vy * dt;
      pellet.x += Math.sin(this.time * 1.2 + pellet.phase) * 6 * dt;
      if (pellet.age > pellet.maxAge || pellet.y > this.sandLine - 6) {
        pellet.dead = true;
      }
    }

    for (const ripple of this.ripples) ripple.age += dt;
    this.ripples = this.ripples.filter((ripple) => ripple.age < ripple.life);

    for (const heart of this.hearts) {
      heart.age += dt;
      heart.x += heart.vx * dt;
      heart.y += heart.vy * dt;
      heart.vy -= 6 * dt;
    }
    this.hearts = this.hearts.filter((heart) => heart.age < heart.life);

    this.updateFish(dt);
    this.pellets = this.pellets.filter((pellet) => !pellet.dead);
  }

  private updateFish(dt: number): void {
    const steer = Math.min(1, dt * 2.1);
    for (const fish of this.fishes) {
      fish.spawnScale = Math.min(1, fish.spawnScale + dt * 2.2);
      fish.eatTimer = Math.max(0, fish.eatTimer - dt);

      let targetX = fish.targetX;
      let targetY = fish.targetY;
      let speed = fish.baseSpeed;
      let chasing: Pellet | null = null;
      let bestDistance = Infinity;
      for (const pellet of this.pellets) {
        if (pellet.dead) continue;
        const distance = Math.hypot(pellet.x - fish.x, pellet.y - fish.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          chasing = pellet;
        }
      }

      if (chasing) {
        targetX = chasing.x;
        targetY = chasing.y;
        speed = fish.baseSpeed * 1.65;
        if (bestDistance < fish.size * 0.56) {
          chasing.dead = true;
          fish.eatTimer = 0.38;
          this.spawnHearts(fish.x, fish.y - fish.size * 0.35, 3);
        }
      } else {
        fish.targetTimer -= dt;
        const targetDistance = Math.hypot(fish.targetX - fish.x, fish.targetY - fish.y);
        if (fish.targetTimer <= 0 || targetDistance < 22) {
          this.pickTarget(fish);
          targetX = fish.targetX;
          targetY = fish.targetY;
        }
      }

      const dx = targetX - fish.x;
      const dy = targetY - fish.y;
      const distance = Math.hypot(dx, dy) || 1;

      let sepX = 0;
      let sepY = 0;
      for (const other of this.fishes) {
        if (other === fish) continue;
        const ox = fish.x - other.x;
        const oy = fish.y - other.y;
        const od = Math.hypot(ox, oy);
        const minDistance = (fish.size + other.size) * 0.72;
        if (od > 0.01 && od < minDistance) {
          const push = ((minDistance - od) / minDistance) * fish.baseSpeed * 1.4;
          sepX += (ox / od) * push;
          sepY += (oy / od) * push;
        }
      }

      let desiredVx = (dx / distance) * speed + sepX;
      let desiredVy = (dy / distance) * speed + sepY;

      const marginX = 28;
      if (fish.x < this.fishMinX + marginX) {
        desiredVx += (this.fishMinX + marginX - fish.x) * 0.9;
      } else if (fish.x > this.fishMaxX - marginX) {
        desiredVx -= (fish.x - (this.fishMaxX - marginX)) * 0.9;
      }
      if (fish.y < this.fishMinY + 14) {
        desiredVy += (this.fishMinY + 14 - fish.y) * 0.9;
      } else if (fish.y > this.fishMaxY - 14) {
        desiredVy -= (fish.y - (this.fishMaxY - 14)) * 0.9;
      }

      fish.vx += (desiredVx - fish.vx) * steer;
      fish.vy += (desiredVy - fish.vy) * steer;
      fish.x += fish.vx * dt;
      fish.y += fish.vy * dt;

      if (fish.x < this.fishMinX) {
        fish.x = this.fishMinX;
        fish.vx = Math.abs(fish.vx) * 0.65;
      } else if (fish.x > this.fishMaxX) {
        fish.x = this.fishMaxX;
        fish.vx = -Math.abs(fish.vx) * 0.65;
      }
      if (fish.y < this.fishMinY) {
        fish.y = this.fishMinY;
        fish.vy = Math.abs(fish.vy) * 0.65;
      } else if (fish.y > this.fishMaxY) {
        fish.y = this.fishMaxY;
        fish.vy = -Math.abs(fish.vy) * 0.65;
      }

      if (Math.abs(fish.vx) > 5) {
        fish.facing = fish.vx >= 0 ? 1 : -1;
      }
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.waterGradient) {
      ctx.fillStyle = this.waterGradient;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    this.drawRays();
    this.drawSurface();
    this.drawSand();
    this.drawSeaweed();
    this.drawBubbles();
    this.drawPellets();
    this.drawFish();
    this.drawHearts();
    this.drawRipples();
  }

  private drawRays(): void {
    const ctx = this.ctx;
    if (!this.rayGradient) return;
    ctx.save();
    ctx.fillStyle = this.rayGradient;
    for (let i = 0; i < 5; i++) {
      const sway = Math.sin(this.time * 0.12 + i * 1.25) * this.width * 0.03;
      const topX = this.width * (0.1 + i * 0.2) + sway;
      const topWidth = this.width * (0.055 + (i % 3) * 0.022);
      const slant = this.width * 0.15 + Math.sin(this.time * 0.09 + i * 0.8) * 36;
      const bottomX = topX + slant;
      const bottomWidth = topWidth * 2.5;
      const bottomY = this.height * 0.82;
      ctx.globalAlpha = 0.62 + 0.3 * Math.sin(this.time * 0.25 + i * 1.7);
      ctx.beginPath();
      ctx.moveTo(topX, 0);
      ctx.lineTo(topX + topWidth, 0);
      ctx.lineTo(bottomX + bottomWidth, bottomY);
      ctx.lineTo(bottomX, bottomY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSurface(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineWidth = 1.5;
    for (let line = 0; line < 2; line++) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${line === 0 ? 0.42 : 0.22})`;
      ctx.beginPath();
      for (let x = -20; x <= this.width + 20; x += 18) {
        const y =
          14 +
          line * 9 +
          Math.sin(x * 0.018 + this.time * (0.75 + line * 0.2)) * 2.4 +
          Math.sin(x * 0.007 - this.time * 0.4 + line) * 1.6;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private sandTopPath(): void {
    const ctx = this.ctx;
    const baseY = this.sandLine;
    ctx.beginPath();
    ctx.moveTo(0, this.height);
    ctx.lineTo(0, baseY + 6);
    ctx.bezierCurveTo(
      this.width * 0.22,
      baseY - 10,
      this.width * 0.42,
      baseY + 15,
      this.width * 0.62,
      baseY + 2
    );
    ctx.bezierCurveTo(
      this.width * 0.8,
      baseY - 9,
      this.width * 0.92,
      baseY + 7,
      this.width,
      baseY + 3
    );
    ctx.lineTo(this.width, this.height);
    ctx.closePath();
  }

  private drawSand(): void {
    const ctx = this.ctx;
    ctx.save();
    this.sandTopPath();
    ctx.fillStyle = this.sandGradient ?? "#efd9b3";
    ctx.fill();

    for (const speck of this.specks) {
      ctx.globalAlpha = speck.alpha;
      ctx.fillStyle = "#fff7e6";
      ctx.beginPath();
      ctx.arc(
        speck.xRatio * this.width,
        this.sandLine + 12 + speck.yRatio * (this.sandHeight - 18),
        speck.r,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const pebble of this.pebbles) {
      const x = pebble.xRatio * this.width;
      const y = this.sandLine + this.sandHeight * pebble.depthRatio;
      ctx.fillStyle = pebble.color;
      ctx.beginPath();
      ctx.ellipse(x, y, pebble.rx, pebble.ry, pebble.rotation, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x - pebble.rx * 0.25, y - pebble.ry * 0.3, pebble.rx * 0.45, pebble.ry * 0.32, -0.25, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // 砂の表面のやわらかいハイライト
    ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, this.sandLine + 6);
    ctx.bezierCurveTo(
      this.width * 0.22,
      this.sandLine - 10,
      this.width * 0.42,
      this.sandLine + 15,
      this.width * 0.62,
      this.sandLine + 2
    );
    ctx.bezierCurveTo(
      this.width * 0.8,
      this.sandLine - 9,
      this.width * 0.92,
      this.sandLine + 7,
      this.width,
      this.sandLine + 3
    );
    ctx.stroke();
    ctx.restore();
  }

  private drawSeaweed(): void {
    const ctx = this.ctx;
    for (const plant of this.seaweed) {
      const baseX = plant.baseXRatio * this.width;
      const baseY = this.height - this.sandHeight * 0.26;
      const height = Math.min(
        this.sandLine - 34,
        Math.max(70, this.height * plant.heightRatio)
      );
      const segments = 6;
      const points: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const sway =
          Math.sin(this.time * 0.8 + plant.phase + t * 1.6) *
            this.width *
            0.012 *
            Math.pow(t, 1.4) +
          Math.sin(this.time * 0.33 + plant.phase) * 3 * t;
        points.push({ x: baseX + sway, y: baseY - height * t });
      }

      ctx.save();
      ctx.strokeStyle = plant.color;
      ctx.lineWidth = plant.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      const first = points[0];
      if (!first) continue;
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) {
        const p = points[i];
        if (p) ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = Math.max(1.2, plant.width * 0.3);
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) {
        const p = points[i];
        if (p) ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      for (let i = 1; i < points.length - 1; i++) {
        const p = points[i];
        if (!p) continue;
        const side = i % 2 === 0 ? 1 : -1;
        const leafLength = 8 + (i / segments) * 7;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(
          side * 0.72 + Math.sin(this.time * 0.9 + plant.phase + i) * 0.1
        );
        ctx.fillStyle = plant.leafColor;
        ctx.beginPath();
        ctx.ellipse(side * leafLength * 0.7, 0, leafLength, plant.width * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private drawBubbles(): void {
    const ctx = this.ctx;
    ctx.save();
    for (const bubble of this.bubbles) {
      const x =
        bubble.baseXRatio * this.width +
        Math.sin(this.time * 1.1 + bubble.phase) * bubble.amp;
      const y = bubble.y;
      ctx.globalAlpha = bubble.alpha;
      ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.62)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, bubble.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = bubble.alpha * 0.9;
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(x - bubble.r * 0.32, y - bubble.r * 0.34, Math.max(0.7, bubble.r * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPellets(): void {
    const ctx = this.ctx;
    for (const pellet of this.pellets) {
      const fade = clamp((pellet.maxAge - pellet.age) / 1.5, 0, 1);
      const x = pellet.x;
      const y = pellet.y;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = "#c98a4b";
      ctx.beginPath();
      ctx.arc(x, y, pellet.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 235, 200, 0.75)";
      ctx.beginPath();
      ctx.arc(x - pellet.r * 0.3, y - pellet.r * 0.35, pellet.r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFish(): void {
    const ctx = this.ctx;
    for (const fish of this.fishes) {
      const s = fish.size;
      const bob = Math.sin(this.time * 1.4 + fish.phase) * 2.2;
      const tilt = clamp(
        Math.atan2(fish.vy, Math.abs(fish.vx) + 42) * 0.85,
        -0.32,
        0.32
      );
      const munch = fish.eatTimer > 0 ? 1 + Math.sin(fish.eatTimer * 24) * 0.035 : 1;
      const scale = fish.spawnScale;
      const palette = fish.palette;

      ctx.save();
      ctx.translate(fish.x, fish.y + bob);
      ctx.rotate(tilt);
      ctx.scale(fish.facing * scale, scale * munch);

      // tail
      const tailWiggle = Math.sin(this.time * 7.5 + fish.phase) * 0.28;
      ctx.save();
      ctx.translate(-s * 0.58, 0);
      ctx.rotate(tailWiggle);
      ctx.fillStyle = palette.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-s * 0.16, -s * 0.25, -s * 0.46, -s * 0.55, -s * 0.84, -s * 0.48);
      ctx.quadraticCurveTo(-s * 0.65, -s * 0.16, -s * 0.65, 0);
      ctx.quadraticCurveTo(-s * 0.65, s * 0.16, -s * 0.84, s * 0.48);
      ctx.bezierCurveTo(-s * 0.46, s * 0.55, -s * 0.16, s * 0.25, 0, 0);
      ctx.fill();
      ctx.restore();

      // top fin
      ctx.fillStyle = palette.fin;
      ctx.beginPath();
      ctx.moveTo(-s * 0.18, -s * 0.35);
      ctx.quadraticCurveTo(-s * 0.02, -s * 0.8, s * 0.28, -s * 0.4);
      ctx.quadraticCurveTo(s * 0.08, -s * 0.38, -s * 0.18, -s * 0.35);
      ctx.fill();

      // body
      fishBodyPath(ctx, s);
      ctx.fillStyle = palette.body;
      ctx.fill();

      // belly and spot clipped to body
      ctx.save();
      fishBodyPath(ctx, s);
      ctx.clip();
      ctx.fillStyle = palette.belly;
      ctx.beginPath();
      ctx.ellipse(s * 0.08, s * 0.23, s * 0.6, s * 0.31, 0, 0, Math.PI * 2);
      ctx.fill();
      if (palette.spot) {
        ctx.fillStyle = palette.spot;
        ctx.beginPath();
        ctx.ellipse(-s * 0.25, -s * 0.16, s * 0.28, s * 0.22, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * 0.12, -s * 0.34, s * 0.16, s * 0.12, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // side fin
      ctx.save();
      ctx.translate(s * 0.06, s * 0.18);
      ctx.rotate(0.55);
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(s * 0.12, s * 0.04, s * 0.22, s * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // cheek blush
      ctx.fillStyle = "rgba(255, 128, 128, 0.22)";
      ctx.beginPath();
      ctx.arc(s * 0.38, s * 0.17, s * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // eye
      ctx.fillStyle = "#24333c";
      ctx.beginPath();
      ctx.arc(s * 0.56, -s * 0.13, s * 0.095, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.beginPath();
      ctx.arc(s * 0.59, -s * 0.16, s * 0.032, 0, Math.PI * 2);
      ctx.fill();

      // tiny mouth
      ctx.strokeStyle = "rgba(60, 55, 55, 0.4)";
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(s * 0.84, s * 0.06, s * 0.07, 0.3, 1.2);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawHearts(): void {
    const ctx = this.ctx;
    for (const heart of this.hearts) {
      const progress = heart.age / heart.life;
      const alpha = Math.sin(Math.min(1, progress) * Math.PI) * 0.9;
      drawHeart(ctx, heart.x, heart.y, heart.size, alpha, heart.color);
    }
  }

  private drawRipples(): void {
    const ctx = this.ctx;
    for (const ripple of this.ripples) {
      const progress = ripple.age / ripple.life;
      const radius = 3 + ripple.maxR * progress;
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.55;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - progress) * 0.28;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
