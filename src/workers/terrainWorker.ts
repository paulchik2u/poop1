/**
 * Terrain Generation WebWorker
 * Generates chunks off the main thread to prevent freezing
 */

import { SimplexNoise, FractalNoise, NoiseUtils } from '../core/math/Noise';

// Worker message types
interface GenerateChunkMessage {
  type: 'generate';
  chunkX: number;
  chunkZ: number;
  seed: number;
}

interface ChunkGeneratedMessage {
  type: 'generated';
  chunkX: number;
  chunkZ: number;
  blocks: Uint8Array;
}

type WorkerMessage = GenerateChunkMessage;
type WorkerResponse = ChunkGeneratedMessage;

// Chunk constants
const CHUNK_SIZE = 16;
const CHUNK_HEIGHT = 256;
const CHUNK_SIZE_SQ = CHUNK_SIZE * CHUNK_SIZE;

// Block IDs
const BLOCKS = {
  AIR: 0, STONE: 1, GRASS: 2, DIRT: 3, BEDROCK: 7,
  WATER: 8, STILL_WATER: 9, SAND: 12, SNOW: 80, CACTUS: 81
};

// Biome types
const BIOME = {
  PLAINS: 0, DESERT: 1, JUNGLE: 2, SNOW_MOUNTAINS: 3,
  OCEAN: 4, TAIGA: 5, SAVANNA: 6, SWAMP: 7, BADLANDS: 8
};

// Noise generators (will be initialized on first message)
let heightNoise: FractalNoise | null = null;
let temperatureNoise: SimplexNoise | null = null;
let humidityNoise: SimplexNoise | null = null;
let caveNoise: FractalNoise | null = null;
let detailNoise: SimplexNoise | null = null;

/**
 * Initialize noise generators with seed
 */
function initNoise(seed: number): void {
  heightNoise = new FractalNoise(
    new SimplexNoise(seed),
    6, 0.5, 2.0, 0.01
  );
  temperatureNoise = new SimplexNoise(seed + 1);
  humidityNoise = new SimplexNoise(seed + 2);
  caveNoise = new FractalNoise(
    new SimplexNoise(seed + 4),
    4, 0.5, 2.0, 0.05
  );
  detailNoise = new SimplexNoise(seed + 5);
}

/**
 * Get biome at position
 */
function getBiomeAt(x: number, z: number): number {
  if (!temperatureNoise || !humidityNoise) return BIOME.PLAINS;
  
  const temp = NoiseUtils.normalize(temperatureNoise.noise2D(x * 0.001, z * 0.001));
  const humid = NoiseUtils.normalize(humidityNoise.noise2D(x * 0.001 + 1000, z * 0.001 + 1000));
  
  if (temp < 0.25) {
    return humid < 0.3 ? BIOME.SNOW_MOUNTAINS : BIOME.TAIGA;
  } else if (temp < 0.5) {
    if (humid < 0.3) return BIOME.SAVANNA;
    if (humid < 0.6) return BIOME.PLAINS;
    return humid < 0.8 ? BIOME.SWAMP : BIOME.OCEAN;
  } else if (temp < 0.75) {
    return humid < 0.6 ? BIOME.DESERT : BIOME.JUNGLE;
  } else {
    return humid < 0.7 ? BIOME.BADLANDS : BIOME.JUNGLE;
  }
}

/**
 * Get terrain height at position
 */
function getHeightAt(x: number, z: number): number {
  if (!heightNoise || !detailNoise) return 64;
  
  const biome = getBiomeAt(x, z);
  let baseHeight = 64;
  let variation = 8;
  
  switch (biome) {
    case BIOME.DESERT: baseHeight = 64; variation = 4; break;
    case BIOME.JUNGLE: baseHeight = 64; variation = 16; break;
    case BIOME.SNOW_MOUNTAINS: baseHeight = 80; variation = 48; break;
    case BIOME.OCEAN: baseHeight = 45; variation = 10; break;
    case BIOME.TAIGA: baseHeight = 66; variation = 12; break;
    case BIOME.SAVANNA: baseHeight = 64; variation = 6; break;
    case BIOME.SWAMP: baseHeight = 62; variation = 4; break;
    case BIOME.BADLANDS: baseHeight = 68; variation = 20; break;
  }
  
  let height = heightNoise.noise2D(x, z);
  height = NoiseUtils.normalize(height);
  height = baseHeight + height * variation;
  
  const detail = detailNoise.noise2D(x * 0.1, z * 0.1);
  height += detail * 2;
  
  return Math.floor(height);
}

/**
 * Generate chunk terrain
 */
function generateChunk(chunkX: number, chunkZ: number): Uint8Array {
  const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
  const worldX = chunkX * CHUNK_SIZE;
  const worldZ = chunkZ * CHUNK_SIZE;
  const seaLevel = 62;
  const bedrockHeight = 5;
  
  // Generate heightmap
  const heightMap = new Int32Array(CHUNK_SIZE * CHUNK_SIZE);
  const biomeMap = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
  
  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      const wx = worldX + x;
      const wz = worldZ + z;
      heightMap[z * CHUNK_SIZE + x] = getHeightAt(wx, wz);
      biomeMap[z * CHUNK_SIZE + x] = getBiomeAt(wx, wz);
    }
  }
  
  // Fill blocks
  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      const height = heightMap[z * CHUNK_SIZE + x];
      const biome = biomeMap[z * CHUNK_SIZE + x];
      
      // Get surface blocks based on biome
      let surfaceBlock = BLOCKS.GRASS;
      let subsurfaceBlock = BLOCKS.DIRT;
      
      switch (biome) {
        case BIOME.DESERT:
        case BIOME.BADLANDS:
          surfaceBlock = BLOCKS.SAND;
          subsurfaceBlock = BLOCKS.SAND;
          break;
        case BIOME.SNOW_MOUNTAINS:
        case BIOME.TAIGA:
          surfaceBlock = BLOCKS.SNOW;
          break;
        case BIOME.OCEAN:
        case BIOME.SWAMP:
          surfaceBlock = BLOCKS.DIRT;
          break;
      }
      
      for (let y = 0; y < CHUNK_HEIGHT; y++) {
        let blockId = BLOCKS.AIR;
        const index = (y * CHUNK_SIZE_SQ) + (z * CHUNK_SIZE) + x;
        
        if (y < bedrockHeight) {
          blockId = BLOCKS.BEDROCK;
        } else if (y < height - 4) {
          blockId = BLOCKS.STONE;
          
          // Ores
          if (y < 16 && Math.random() < 0.01) blockId = 56; // Diamond
          else if (y < 32 && Math.random() < 0.02) blockId = 14; // Gold
          else if (y < 48 && Math.random() < 0.03) blockId = 15; // Iron
          else if (y < 64 && Math.random() < 0.04) blockId = 16; // Coal
        } else if (y < height) {
          blockId = subsurfaceBlock;
        } else if (y === height) {
          blockId = surfaceBlock;
        } else if (y <= seaLevel && y > height) {
          blockId = BLOCKS.STILL_WATER;
        }
        
        // Caves
        if (y > bedrockHeight && y < height - 2 && caveNoise) {
          const caveValue = caveNoise.noise3D(worldX + x, y, worldZ + z);
          if (caveValue > 0.6) {
            blockId = BLOCKS.AIR;
          }
        }
        
        blocks[index] = blockId;
      }
    }
  }
  
  return blocks;
}

// Message handler
self.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const msg = e.data;
  
  switch (msg.type) {
    case 'generate':
      // Initialize noise if needed
      if (!heightNoise) {
        initNoise(msg.seed);
      }
      
      // Generate chunk
      const blocks = generateChunk(msg.chunkX, msg.chunkZ);
      
      // Send response
      const response: ChunkGeneratedMessage = {
        type: 'generated',
        chunkX: msg.chunkX,
        chunkZ: msg.chunkZ,
        blocks
      };
      
      self.postMessage(response, [blocks.buffer]);
      break;
  }
};

export {};
