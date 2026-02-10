/**
 * Terrain Generator - Procedural world generation with biomes
 * Desert, Jungle, Snow Mountains, Crystal Caves
 */

import { SimplexNoise, FractalNoise, NoiseUtils } from '../core/math/Noise';
import { Chunk, CHUNK_SIZE, CHUNK_HEIGHT } from './Chunk';

/**
 * Biome types
 */
export enum BiomeType {
  PLAINS = 0,
  DESERT = 1,
  JUNGLE = 2,
  SNOW_MOUNTAINS = 3,
  OCEAN = 4,
  TAIGA = 5,
  SAVANNA = 6,
  SWAMP = 7,
  BADLANDS = 8
}

/**
 * Biome configuration
 */
export interface BiomeConfig {
  name: string;
  type: BiomeType;
  baseHeight: number;
  heightVariation: number;
  temperature: number;    // 0 = cold, 1 = hot
  humidity: number;       // 0 = dry, 1 = wet
  surfaceBlock: number;   // Top block
  subsurfaceBlock: number; // Below surface
  fillerBlock: number;    // Deep underground
  treeChance: number;     // 0-1
  grassChance: number;    // 0-1
  waterLevel: number;     // Sea level
}

/**
 * Default biome configurations
 */
export const BIOME_CONFIGS: Record<BiomeType, BiomeConfig> = {
  [BiomeType.PLAINS]: {
    name: 'Plains',
    type: BiomeType.PLAINS,
    baseHeight: 64,
    heightVariation: 8,
    temperature: 0.5,
    humidity: 0.5,
    surfaceBlock: 2,      // Grass
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0.01,
    grassChance: 0.3,
    waterLevel: 62
  },
  [BiomeType.DESERT]: {
    name: 'Desert',
    type: BiomeType.DESERT,
    baseHeight: 64,
    heightVariation: 4,
    temperature: 0.9,
    humidity: 0.1,
    surfaceBlock: 12,     // Sand
    subsurfaceBlock: 12,  // Sand
    fillerBlock: 1,       // Stone
    treeChance: 0.005,    // Cacti
    grassChance: 0,
    waterLevel: 62
  },
  [BiomeType.JUNGLE]: {
    name: 'Jungle',
    type: BiomeType.JUNGLE,
    baseHeight: 64,
    heightVariation: 16,
    temperature: 0.8,
    humidity: 0.9,
    surfaceBlock: 2,      // Grass
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0.15,
    grassChance: 0.5,
    waterLevel: 62
  },
  [BiomeType.SNOW_MOUNTAINS]: {
    name: 'Snow Mountains',
    type: BiomeType.SNOW_MOUNTAINS,
    baseHeight: 80,
    heightVariation: 48,
    temperature: 0.1,
    humidity: 0.6,
    surfaceBlock: 80,     // Snow
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0.02,
    grassChance: 0,
    waterLevel: 62
  },
  [BiomeType.OCEAN]: {
    name: 'Ocean',
    type: BiomeType.OCEAN,
    baseHeight: 45,
    heightVariation: 10,
    temperature: 0.5,
    humidity: 1.0,
    surfaceBlock: 3,      // Dirt
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0,
    grassChance: 0,
    waterLevel: 62
  },
  [BiomeType.TAIGA]: {
    name: 'Taiga',
    type: BiomeType.TAIGA,
    baseHeight: 66,
    heightVariation: 12,
    temperature: 0.2,
    humidity: 0.4,
    surfaceBlock: 80,     // Snow
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0.08,
    grassChance: 0.1,
    waterLevel: 62
  },
  [BiomeType.SAVANNA]: {
    name: 'Savanna',
    type: BiomeType.SAVANNA,
    baseHeight: 64,
    heightVariation: 6,
    temperature: 0.7,
    humidity: 0.3,
    surfaceBlock: 2,      // Grass
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0.03,
    grassChance: 0.4,
    waterLevel: 62
  },
  [BiomeType.SWAMP]: {
    name: 'Swamp',
    type: BiomeType.SWAMP,
    baseHeight: 62,
    heightVariation: 4,
    temperature: 0.6,
    humidity: 0.9,
    surfaceBlock: 3,      // Dirt
    subsurfaceBlock: 3,   // Dirt
    fillerBlock: 1,       // Stone
    treeChance: 0.05,
    grassChance: 0.2,
    waterLevel: 63
  },
  [BiomeType.BADLANDS]: {
    name: 'Badlands',
    type: BiomeType.BADLANDS,
    baseHeight: 68,
    heightVariation: 20,
    temperature: 0.8,
    humidity: 0.2,
    surfaceBlock: 179,    // Red sand
    subsurfaceBlock: 179, // Red sand
    fillerBlock: 1,       // Stone
    treeChance: 0,
    grassChance: 0,
    waterLevel: 62
  }
};

/**
 * Block IDs
 */
export const BLOCKS = {
  AIR: 0,
  STONE: 1,
  GRASS: 2,
  DIRT: 3,
  COBBLESTONE: 4,
  OAK_PLANKS: 5,
  OAK_SAPLING: 6,
  BEDROCK: 7,
  WATER: 8,
  STILL_WATER: 9,
  LAVA: 10,
  SAND: 12,
  GRAVEL: 13,
  GOLD_ORE: 14,
  IRON_ORE: 15,
  COAL_ORE: 16,
  OAK_LOG: 17,
  OAK_LEAVES: 18,
  GLASS: 20,
  SNOW: 80,
  ICE: 79,
  CACTUS: 81,
  CLAY: 82,
  RED_SAND: 179,
  CRYSTAL: 200,    // Custom crystal block
  EMERALD_CRYSTAL: 201,
  RUBY_CRYSTAL: 202,
  SAPPHIRE_CRYSTAL: 203
};

/**
 * Terrain generator configuration
 */
export interface TerrainGeneratorConfig {
  seed: number;
  seaLevel: number;
  bedrockHeight: number;
  caveChance: number;
  crystalCaveChance: number;
}

/**
 * Terrain Generator
 * Generates infinite procedural terrain with multiple biomes
 */
export class TerrainGenerator {
  private config: TerrainGeneratorConfig;
  
  // Noise generators
  private heightNoise: FractalNoise;
  private biomeNoise: SimplexNoise;
  private temperatureNoise: SimplexNoise;
  private humidityNoise: SimplexNoise;
  private caveNoise: FractalNoise;
  private detailNoise: SimplexNoise;
  
  constructor(config: Partial<TerrainGeneratorConfig> = {}) {
    this.config = {
      seed: config.seed ?? 12345,
      seaLevel: config.seaLevel ?? 62,
      bedrockHeight: config.bedrockHeight ?? 5,
      caveChance: config.caveChance ?? 0.02,
      crystalCaveChance: config.crystalCaveChance ?? 0.001
    };
    
    // Initialize noise generators with seed offsets
    const seed = this.config.seed;
    this.heightNoise = new FractalNoise(
      new SimplexNoise(seed),
      6,      // octaves
      0.5,    // persistence
      2.0,    // lacunarity
      0.01    // scale
    );
    
    this.biomeNoise = new SimplexNoise(seed + 1);
    this.temperatureNoise = new SimplexNoise(seed + 2);
    this.humidityNoise = new SimplexNoise(seed + 3);
    
    this.caveNoise = new FractalNoise(
      new SimplexNoise(seed + 4),
      4,
      0.5,
      2.0,
      0.05
    );
    
    this.detailNoise = new SimplexNoise(seed + 5);
  }
  
  /**
   * Get biome at world position
   */
  getBiomeAt(worldX: number, worldZ: number): BiomeType {
    // Sample temperature and humidity
    const temp = NoiseUtils.normalize(this.temperatureNoise.noise2D(worldX * 0.001, worldZ * 0.001));
    const humid = NoiseUtils.normalize(this.humidityNoise.noise2D(worldX * 0.001 + 1000, worldZ * 0.001 + 1000));
    
    // Biome selection based on Whittaker diagram
    if (temp < 0.25) {
      if (humid < 0.3) return BiomeType.SNOW_MOUNTAINS;
      return BiomeType.TAIGA;
    } else if (temp < 0.5) {
      if (humid < 0.3) return BiomeType.SAVANNA;
      if (humid < 0.6) return BiomeType.PLAINS;
      if (humid < 0.8) return BiomeType.SWAMP;
      return BiomeType.OCEAN;
    } else if (temp < 0.75) {
      if (humid < 0.3) return BiomeType.DESERT;
      if (humid < 0.6) return BiomeType.SAVANNA;
      return BiomeType.JUNGLE;
    } else {
      if (humid < 0.4) return BiomeType.BADLANDS;
      if (humid < 0.7) return BiomeType.DESERT;
      return BiomeType.JUNGLE;
    }
  }
  
  /**
   * Get interpolated biome config at position
   */
  getBiomeConfigAt(worldX: number, worldZ: number): BiomeConfig {
    const biome = this.getBiomeAt(worldX, worldZ);
    return BIOME_CONFIGS[biome];
  }
  
  /**
   * Generate terrain height at position
   */
  getHeightAt(worldX: number, worldZ: number): number {
    const biome = this.getBiomeConfigAt(worldX, worldZ);
    
    // Base height from noise
    let height = this.heightNoise.noise2D(worldX, worldZ);
    height = NoiseUtils.normalize(height);
    
    // Apply biome-specific height
    height = biome.baseHeight + height * biome.heightVariation;
    
    // Add detail noise
    const detail = this.detailNoise.noise2D(worldX * 0.1, worldZ * 0.1);
    height += detail * 2;
    
    return Math.floor(height);
  }
  
  /**
   * Generate chunk terrain
   */
  generateChunk(chunk: Chunk): void {
    const worldX = chunk.worldX;
    const worldZ = chunk.worldZ;
    
    // Generate heightmap for chunk
    const heightMap = new Int32Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomeMap = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const wx = worldX + x;
        const wz = worldZ + z;
        
        heightMap[z * CHUNK_SIZE + x] = this.getHeightAt(wx, wz);
        biomeMap[z * CHUNK_SIZE + x] = this.getBiomeAt(wx, wz);
      }
    }
    
    // Fill chunk with blocks
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const height = heightMap[z * CHUNK_SIZE + x];
        const biomeType = biomeMap[z * CHUNK_SIZE + x];
        const biome = BIOME_CONFIGS[biomeType];
        
        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let blockId = BLOCKS.AIR;
          
          // Bedrock layer
          if (y < this.config.bedrockHeight) {
            blockId = BLOCKS.BEDROCK;
          }
          // Underground
          else if (y < height - 4) {
            blockId = biome.fillerBlock;
            
            // Add ores
            if (y < 16 && Math.random() < 0.01) {
              blockId = BLOCKS.DIAMOND_ORE;
            } else if (y < 32 && Math.random() < 0.02) {
              blockId = BLOCKS.GOLD_ORE;
            } else if (y < 48 && Math.random() < 0.03) {
              blockId = BLOCKS.IRON_ORE;
            } else if (y < 64 && Math.random() < 0.04) {
              blockId = BLOCKS.COAL_ORE;
            }
          }
          // Subsurface
          else if (y < height) {
            blockId = biome.subsurfaceBlock;
          }
          // Surface
          else if (y === height) {
            blockId = biome.surfaceBlock;
          }
          // Water
          else if (y <= this.config.seaLevel && y > height) {
            blockId = BLOCKS.STILL_WATER;
          }
          
          // Generate caves
          if (y > this.config.bedrockHeight && y < height - 2) {
            const caveValue = this.caveNoise.noise3D(
              worldX + x,
              y,
              worldZ + z
            );
            
            if (caveValue > 0.6) {
              blockId = BLOCKS.AIR;
              
              // Crystal caves
              if (caveValue > 0.85 && Math.random() < this.config.crystalCaveChance) {
                const crystalType = Math.floor(Math.random() * 3);
                blockId = BLOCKS.CRYSTAL + crystalType;
              }
            }
          }
          
          chunk.setBlock(x, y, z, blockId);
        }
      }
    }
    
    // Generate structures (trees, etc.)
    this.generateStructures(chunk, heightMap, biomeMap);
  }
  
  /**
   * Generate structures in chunk
   */
  private generateStructures(
    chunk: Chunk,
    heightMap: Int32Array,
    biomeMap: Uint8Array
  ): void {
    for (let z = 2; z < CHUNK_SIZE - 2; z++) {
      for (let x = 2; x < CHUNK_SIZE - 2; x++) {
        const height = heightMap[z * CHUNK_SIZE + x];
        const biomeType = biomeMap[z * CHUNK_SIZE + x];
        const biome = BIOME_CONFIGS[biomeType];
        
        // Only generate above water
        if (height <= this.config.seaLevel) continue;
        
        // Trees
        if (Math.random() < biome.treeChance) {
          if (biomeType === BiomeType.DESERT) {
            // Cactus
            this.generateCactus(chunk, x, height + 1, z);
          } else if (biomeType === BiomeType.JUNGLE) {
            // Large jungle tree
            this.generateTree(chunk, x, height + 1, z, 8, 3);
          } else if (biomeType === BiomeType.SNOW_MOUNTAINS || biomeType === BiomeType.TAIGA) {
            // Spruce tree
            this.generateSpruceTree(chunk, x, height + 1, z);
          } else {
            // Oak tree
            this.generateTree(chunk, x, height + 1, z, 5, 2);
          }
        }
      }
    }
  }
  
  /**
   * Generate a simple tree
   */
  private generateTree(
    chunk: Chunk,
    x: number, y: number, z: number,
    height: number, trunkWidth: number
  ): void {
    // Trunk
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < trunkWidth; tx++) {
        for (let tz = 0; tz < trunkWidth; tz++) {
          const bx = x + tx - Math.floor(trunkWidth / 2);
          const bz = z + tz - Math.floor(trunkWidth / 2);
          if (chunk.isValidCoord(bx, y + ty, bz)) {
            chunk.setBlock(bx, y + ty, bz, BLOCKS.OAK_LOG);
          }
        }
      }
    }
    
    // Leaves
    const leafRadius = 2;
    const leafStart = height - 2;
    
    for (let ly = leafStart; ly < height + 2; ly++) {
      const radius = ly < height ? leafRadius : leafRadius - 1;
      for (let lx = -radius; lx <= radius; lx++) {
        for (let lz = -radius; lz <= radius; lz++) {
          if (Math.abs(lx) === radius && Math.abs(lz) === radius) continue;
          
          const bx = x + lx;
          const by = y + ly;
          const bz = z + lz;
          
          if (chunk.isValidCoord(bx, by, bz)) {
            if (chunk.getBlock(bx, by, bz) === BLOCKS.AIR) {
              chunk.setBlock(bx, by, bz, BLOCKS.OAK_LEAVES);
            }
          }
        }
      }
    }
  }
  
  /**
   * Generate spruce tree (pointy)
   */
  private generateSpruceTree(chunk: Chunk, x: number, y: number, z: number): void {
    const height = 8 + Math.floor(Math.random() * 4);
    
    // Trunk
    for (let ty = 0; ty < height; ty++) {
      if (chunk.isValidCoord(x, y + ty, z)) {
        chunk.setBlock(x, y + ty, z, BLOCKS.OAK_LOG);
      }
    }
    
    // Pointy leaves
    for (let ly = 2; ly < height; ly++) {
      const radius = Math.max(0, Math.floor((height - ly) / 2));
      for (let lx = -radius; lx <= radius; lx++) {
        for (let lz = -radius; lz <= radius; lz++) {
          const bx = x + lx;
          const by = y + ly;
          const bz = z + lz;
          
          if (chunk.isValidCoord(bx, by, bz)) {
            if (chunk.getBlock(bx, by, bz) === BLOCKS.AIR) {
              chunk.setBlock(bx, by, bz, BLOCKS.OAK_LEAVES);
            }
          }
        }
      }
    }
  }
  
  /**
   * Generate cactus
   */
  private generateCactus(chunk: Chunk, x: number, y: number, z: number): void {
    const height = 2 + Math.floor(Math.random() * 3);
    
    for (let ty = 0; ty < height; ty++) {
      if (chunk.isValidCoord(x, y + ty, z)) {
        chunk.setBlock(x, y + ty, z, BLOCKS.CACTUS);
      }
    }
  }
}

// Diamond ore constant (was missing)
const BLOCKS_DIAMOND_ORE = 56;
export { BLOCKS_DIAMOND_ORE as BLOCKS };
