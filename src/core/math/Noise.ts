/**
 * Noise Functions for Procedural Generation
 * Includes Perlin, Simplex, and Worley noise implementations
 */

/**
 * Permutation table for noise calculations
 */
const PERM = new Uint8Array(512);
const GRAD3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
];

/**
 * Initialize permutation table with seed
 */
function initPerm(seed: number): void {
  const p = new Uint8Array(256);
  
  // Initialize with values 0-255
  for (let i = 0; i < 256; i++) {
    p[i] = i;
  }
  
  // Shuffle using seed
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  
  // Duplicate for overflow
  for (let i = 0; i < 512; i++) {
    PERM[i] = p[i & 255];
  }
}

/**
 * Fast floor function
 */
function fastFloor(x: number): number {
  return x > 0 ? x | 0 : (x | 0) - 1;
}

/**
 * Dot product for 3D gradient
 */
function dot3(g: number[], x: number, y: number, z: number): number {
  return g[0] * x + g[1] * y + g[2] * z;
}

/**
 * Quintic interpolation curve (smoother than cubic)
 */
function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Linear interpolation
 */
function lerp(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

/**
 * Base noise class
 */
export abstract class Noise {
  protected seed: number;
  
  constructor(seed: number = 0) {
    this.seed = seed;
  }
  
  setSeed(seed: number): void {
    this.seed = seed;
  }
  
  abstract noise2D(x: number, y: number): number;
  abstract noise3D(x: number, y: number, z: number): number;
}

/**
 * Simplex Noise Implementation
 * Faster than Perlin and has fewer directional artifacts
 */
export class SimplexNoise extends Noise {
  private readonly F2: number = 0.5 * (Math.sqrt(3) - 1);
  private readonly G2: number = (3 - Math.sqrt(3)) / 6;
  private readonly F3: number = 1 / 3;
  private readonly G3: number = 1 / 6;
  
  constructor(seed: number = 0) {
    super(seed);
    initPerm(seed);
  }
  
  setSeed(seed: number): void {
    super.setSeed(seed);
    initPerm(seed);
  }
  
  /**
   * 2D Simplex Noise
   * Returns value in range [-1, 1]
   */
  noise2D(x: number, y: number): number {
    const F2 = this.F2;
    const G2 = this.G2;
    
    // Skew input space to determine simplex cell
    const s = (x + y) * F2;
    const i = fastFloor(x + s);
    const j = fastFloor(y + s);
    
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    
    // Determine which simplex we're in
    let i1: number, j1: number;
    if (x0 > y0) {
      i1 = 1;
      j1 = 0;
    } else {
      i1 = 0;
      j1 = 1;
    }
    
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    
    // Hash coordinates
    const ii = i & 255;
    const jj = j & 255;
    
    // Calculate contributions from three corners
    let n0 = 0, n1 = 0, n2 = 0;
    
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      const gi0 = PERM[ii + PERM[jj]] % 12;
      t0 *= t0;
      n0 = t0 * t0 * dot3(GRAD3[gi0], x0, y0, 0);
    }
    
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      const gi1 = PERM[ii + i1 + PERM[jj + j1]] % 12;
      t1 *= t1;
      n1 = t1 * t1 * dot3(GRAD3[gi1], x1, y1, 0);
    }
    
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      const gi2 = PERM[ii + 1 + PERM[jj + 1]] % 12;
      t2 *= t2;
      n2 = t2 * t2 * dot3(GRAD3[gi2], x2, y2, 0);
    }
    
    // Scale to [-1, 1]
    return 70 * (n0 + n1 + n2);
  }
  
  /**
   * 3D Simplex Noise
   * Returns value in range [-1, 1]
   */
  noise3D(x: number, y: number, z: number): number {
    const F3 = this.F3;
    const G3 = this.G3;
    
    // Skew input space
    const s = (x + y + z) * F3;
    const i = fastFloor(x + s);
    const j = fastFloor(y + s);
    const k = fastFloor(z + s);
    
    const t = (i + j + k) * G3;
    const X0 = i - t;
    const Y0 = j - t;
    const Z0 = k - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    const z0 = z - Z0;
    
    // Determine simplex
    let i1: number, j1: number, k1: number;
    let i2: number, j2: number, k2: number;
    
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1; j1 = 0; k1 = 0;
        i2 = 1; j2 = 1; k2 = 0;
      } else if (x0 >= z0) {
        i1 = 1; j1 = 0; k1 = 0;
        i2 = 1; j2 = 0; k2 = 1;
      } else {
        i1 = 0; j1 = 0; k1 = 1;
        i2 = 1; j2 = 0; k2 = 1;
      }
    } else {
      if (y0 < z0) {
        i1 = 0; j1 = 0; k1 = 1;
        i2 = 0; j2 = 1; k2 = 1;
      } else if (x0 < z0) {
        i1 = 0; j1 = 1; k1 = 0;
        i2 = 0; j2 = 1; k2 = 1;
      } else {
        i1 = 0; j1 = 1; k1 = 0;
        i2 = 1; j2 = 1; k2 = 0;
      }
    }
    
    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3;
    const y2 = y0 - j2 + 2 * G3;
    const z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3;
    const y3 = y0 - 1 + 3 * G3;
    const z3 = z0 - 1 + 3 * G3;
    
    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;
    
    let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
    
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 >= 0) {
      const gi0 = PERM[ii + PERM[jj + PERM[kk]]] % 12;
      t0 *= t0;
      n0 = t0 * t0 * dot3(GRAD3[gi0], x0, y0, z0);
    }
    
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 >= 0) {
      const gi1 = PERM[ii + i1 + PERM[jj + j1 + PERM[kk + k1]]] % 12;
      t1 *= t1;
      n1 = t1 * t1 * dot3(GRAD3[gi1], x1, y1, z1);
    }
    
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 >= 0) {
      const gi2 = PERM[ii + i2 + PERM[jj + j2 + PERM[kk + k2]]] % 12;
      t2 *= t2;
      n2 = t2 * t2 * dot3(GRAD3[gi2], x2, y2, z2);
    }
    
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 >= 0) {
      const gi3 = PERM[ii + 1 + PERM[jj + 1 + PERM[kk + 1]]] % 12;
      t3 *= t3;
      n3 = t3 * t3 * dot3(GRAD3[gi3], x3, y3, z3);
    }
    
    return 32 * (n0 + n1 + n2 + n3);
  }
}

/**
 * Perlin Noise Implementation
 * Classic gradient noise
 */
export class PerlinNoise extends Noise {
  constructor(seed: number = 0) {
    super(seed);
    initPerm(seed);
  }
  
  setSeed(seed: number): void {
    super.setSeed(seed);
    initPerm(seed);
  }
  
  /**
   * 2D Perlin Noise
   */
  noise2D(x: number, y: number): number {
    const X = fastFloor(x) & 255;
    const Y = fastFloor(y) & 255;
    
    x -= fastFloor(x);
    y -= fastFloor(y);
    
    const u = quintic(x);
    const v = quintic(y);
    
    const A = PERM[X] + Y;
    const B = PERM[X + 1] + Y;
    
    const g00 = PERM[A] % 4;
    const g10 = PERM[B] % 4;
    const g01 = PERM[A + 1] % 4;
    const g11 = PERM[B + 1] % 4;
    
    const n00 = this.grad2(g00, x, y);
    const n10 = this.grad2(g10, x - 1, y);
    const n01 = this.grad2(g01, x, y - 1);
    const n11 = this.grad2(g11, x - 1, y - 1);
    
    const nx0 = lerp(n00, n10, u);
    const nx1 = lerp(n01, n11, u);
    
    return lerp(nx0, nx1, v);
  }
  
  /**
   * 3D Perlin Noise
   */
  noise3D(x: number, y: number, z: number): number {
    const X = fastFloor(x) & 255;
    const Y = fastFloor(y) & 255;
    const Z = fastFloor(z) & 255;
    
    x -= fastFloor(x);
    y -= fastFloor(y);
    z -= fastFloor(z);
    
    const u = quintic(x);
    const v = quintic(y);
    const w = quintic(z);
    
    const A = PERM[X] + Y;
    const AA = PERM[A] + Z;
    const AB = PERM[A + 1] + Z;
    const B = PERM[X + 1] + Y;
    const BA = PERM[B] + Z;
    const BB = PERM[B + 1] + Z;
    
    return lerp(
      lerp(
        lerp(this.grad3(PERM[AA], x, y, z), this.grad3(PERM[BA], x - 1, y, z), u),
        lerp(this.grad3(PERM[AB], x, y - 1, z), this.grad3(PERM[BB], x - 1, y - 1, z), u),
        v
      ),
      lerp(
        lerp(this.grad3(PERM[AA + 1], x, y, z - 1), this.grad3(PERM[BA + 1], x - 1, y, z - 1), u),
        lerp(this.grad3(PERM[AB + 1], x, y - 1, z - 1), this.grad3(PERM[BB + 1], x - 1, y - 1, z - 1), u),
        v
      ),
      w
    );
  }
  
  private grad2(hash: number, x: number, y: number): number {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }
  
  private grad3(hash: number, x: number, y: number, z: number): number {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }
}

/**
 * Worley (Cellular) Noise
 * Creates cell-like patterns
 */
export class WorleyNoise extends Noise {
  private distanceFunction: 'euclidean' | 'manhattan' | 'chebyshev' = 'euclidean';
  private points: Map<string, number[]> = new Map();
  private cellSize: number;
  
  constructor(seed: number = 0, cellSize: number = 32) {
    super(seed);
    this.cellSize = cellSize;
  }
  
  setSeed(seed: number): void {
    super.setSeed(seed);
    this.points.clear();
  }
  
  private getCellPoints(cellX: number, cellY: number): number[] {
    const key = `${cellX},${cellY}`;
    if (this.points.has(key)) {
      return this.points.get(key)!;
    }
    
    // Generate random point within cell
    const seed = this.seed + cellX * 374761393 + cellY * 668265263;
    const rng = this.seededRandom(seed);
    
    const points = [
      (rng() + cellX) * this.cellSize,
      (rng() + cellY) * this.cellSize
    ];
    
    this.points.set(key, points);
    return points;
  }
  
  private seededRandom(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  
  noise2D(x: number, y: number): number {
    const cellX = Math.floor(x / this.cellSize);
    const cellY = Math.floor(y / this.cellSize);
    
    let minDist = Infinity;
    
    // Check neighboring cells
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const neighborX = cellX + dx;
        const neighborY = cellY + dy;
        
        const point = this.getCellPoints(neighborX, neighborY);
        const dist = this.distance(x, y, point[0], point[1]);
        
        minDist = Math.min(minDist, dist);
      }
    }
    
    return minDist / this.cellSize;
  }
  
  noise3D(x: number, y: number, z: number): number {
    // Simplified 3D - just use 2D with z as offset
    return this.noise2D(x + z * 0.5, y + z * 0.5);
  }
  
  private distance(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    
    switch (this.distanceFunction) {
      case 'manhattan':
        return Math.abs(dx) + Math.abs(dy);
      case 'chebyshev':
        return Math.max(Math.abs(dx), Math.abs(dy));
      default:
        return Math.sqrt(dx * dx + dy * dy);
    }
  }
}

/**
 * Fractal Brownian Motion (FBM)
 * Combines multiple octaves of noise for more natural results
 */
export class FractalNoise {
  private noise: Noise;
  private octaves: number;
  private persistence: number;
  private lacunarity: number;
  private scale: number;
  
  constructor(
    noise: Noise,
    octaves: number = 6,
    persistence: number = 0.5,
    lacunarity: number = 2.0,
    scale: number = 1.0
  ) {
    this.noise = noise;
    this.octaves = octaves;
    this.persistence = persistence;
    this.lacunarity = lacunarity;
    this.scale = scale;
  }
  
  /**
   * 2D Fractal Noise
   * Returns value in range [-1, 1]
   */
  noise2D(x: number, y: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxValue = 0;
    
    x *= this.scale;
    y *= this.scale;
    
    for (let i = 0; i < this.octaves; i++) {
      value += this.noise.noise2D(x * frequency, y * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= this.persistence;
      frequency *= this.lacunarity;
    }
    
    return value / maxValue;
  }
  
  /**
   * 3D Fractal Noise
   */
  noise3D(x: number, y: number, z: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxValue = 0;
    
    x *= this.scale;
    y *= this.scale;
    z *= this.scale;
    
    for (let i = 0; i < this.octaves; i++) {
      value += this.noise.noise3D(x * frequency, y * frequency, z * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= this.persistence;
      frequency *= this.lacunarity;
    }
    
    return value / maxValue;
  }
  
  /**
   * Ridged multifractal - creates sharp ridges
   */
  ridged2D(x: number, y: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let weight = 1;
    
    x *= this.scale;
    y *= this.scale;
    
    for (let i = 0; i < this.octaves; i++) {
      let signal = this.noise.noise2D(x * frequency, y * frequency);
      signal = Math.abs(signal);
      signal = 1 - signal;
      signal *= signal * weight;
      weight = Math.min(1, Math.max(0, signal * 2));
      value += signal * amplitude;
      amplitude *= this.persistence;
      frequency *= this.lacunarity;
    }
    
    return value * 0.5;
  }
}

/**
 * Utility functions for terrain generation
 */
export class NoiseUtils {
  /**
   * Remap value from one range to another
   */
  static remap(value: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
    return outMin + (value - inMin) * (outMax - outMin) / (inMax - inMin);
  }
  
  /**
   * Clamp value to range
   */
  static clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }
  
  /**
   * Smooth minimum
   */
  static smin(a: number, b: number, k: number = 0.1): number {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }
  
  /**
   * Smooth maximum
   */
  static smax(a: number, b: number, k: number = 0.1): number {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  }
  
  /**
   * Convert noise to 0-1 range
   */
  static normalize(value: number): number {
    return (value + 1) * 0.5;
  }
  
  /**
   * Apply exponential curve for more interesting terrain
   */
  static exponential(value: number, exponent: number = 1.5): number {
    const normalized = NoiseUtils.normalize(value);
    return Math.pow(normalized, exponent) * 2 - 1;
  }
}
