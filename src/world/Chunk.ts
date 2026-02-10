/**
 * Chunk System - Voxel world chunk management
 * CCW (Counter-Clockwise) winding order for correct face culling
 */

import { Vector3 } from '../core/math/Vector3';

/**
 * Chunk dimensions
 */
export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 256;
export const CHUNK_SIZE_SQ = CHUNK_SIZE * CHUNK_SIZE;

/**
 * Block face definitions with CCW winding order
 * When looking at a face, vertices go counter-clockwise
 */
export const BLOCK_FACES = {
  // Top face (Y+)
  top: {
    normal: [0, 1, 0] as [number, number, number],
    vertices: [
      // CCW when looking from above
      [0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]
    ] as [number, number, number][],
    uvs: [
      [0, 0], [0, 1], [1, 1], [1, 0]
    ] as [number, number][]
  },
  // Bottom face (Y-)
  bottom: {
    normal: [0, -1, 0] as [number, number, number],
    vertices: [
      // CCW when looking from below
      [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]
    ] as [number, number, number][],
    uvs: [
      [0, 0], [0, 1], [1, 1], [1, 0]
    ] as [number, number][]
  },
  // North face (Z-)
  north: {
    normal: [0, 0, -1] as [number, number, number],
    vertices: [
      // CCW when looking from north
      [1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]
    ] as [number, number, number][],
    uvs: [
      [0, 0], [1, 0], [1, 1], [0, 1]
    ] as [number, number][]
  },
  // South face (Z+)
  south: {
    normal: [0, 0, 1] as [number, number, number],
    vertices: [
      // CCW when looking from south
      [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]
    ] as [number, number, number][],
    uvs: [
      [0, 0], [1, 0], [1, 1], [0, 1]
    ] as [number, number][]
  },
  // West face (X-)
  west: {
    normal: [-1, 0, 0] as [number, number, number],
    vertices: [
      // CCW when looking from west
      [0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]
    ] as [number, number, number][],
    uvs: [
      [0, 0], [1, 0], [1, 1], [0, 1]
    ] as [number, number][]
  },
  // East face (X+)
  east: {
    normal: [1, 0, 0] as [number, number, number],
    vertices: [
      // CCW when looking from east
      [1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]
    ] as [number, number, number][],
    uvs: [
      [0, 0], [1, 0], [1, 1], [0, 1]
    ] as [number, number][]
  }
};

export type BlockFace = keyof typeof BLOCK_FACES;

/**
 * Block data stored in chunk
 */
export interface BlockData {
  id: number;
  metadata: number;
  light: number;
}

/**
 * Chunk mesh data for rendering
 */
export interface ChunkMesh {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  indexCount: number;
}

/**
 * Chunk position in world
 */
export interface ChunkPos {
  x: number;
  z: number;
}

/**
 * Single chunk containing voxel data
 */
export class Chunk {
  readonly x: number;
  readonly z: number;
  readonly worldX: number;
  readonly worldZ: number;
  
  private blocks: Uint8Array;
  private metadata: Uint8Array;
  private light: Uint8Array;
  
  private meshDirty: boolean = true;
  private mesh: ChunkMesh | null = null;
  
  constructor(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.worldX = x * CHUNK_SIZE;
    this.worldZ = z * CHUNK_SIZE;
    
    // Allocate arrays
    const size = CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE;
    this.blocks = new Uint8Array(size);
    this.metadata = new Uint8Array(size);
    this.light = new Uint8Array(size);
  }
  
  /**
   * Get block index from local coordinates
   */
  private getIndex(x: number, y: number, z: number): number {
    return (y * CHUNK_SIZE_SQ) + (z * CHUNK_SIZE) + x;
  }
  
  /**
   * Check if local coordinates are valid
   */
  isValidCoord(x: number, y: number, z: number): boolean {
    return x >= 0 && x < CHUNK_SIZE &&
           y >= 0 && y < CHUNK_HEIGHT &&
           z >= 0 && z < CHUNK_SIZE;
  }
  
  /**
   * Get block ID at local coordinates
   */
  getBlock(x: number, y: number, z: number): number {
    if (!this.isValidCoord(x, y, z)) return 0;
    return this.blocks[this.getIndex(x, y, z)];
  }
  
  /**
   * Set block ID at local coordinates
   */
  setBlock(x: number, y: number, z: number, blockId: number): void {
    if (!this.isValidCoord(x, y, z)) return;
    this.blocks[this.getIndex(x, y, z)] = blockId;
    this.meshDirty = true;
  }
  
  /**
   * Get block metadata
   */
  getMetadata(x: number, y: number, z: number): number {
    if (!this.isValidCoord(x, y, z)) return 0;
    return this.metadata[this.getIndex(x, y, z)];
  }
  
  /**
   * Set block metadata
   */
  setMetadata(x: number, y: number, z: number, value: number): void {
    if (!this.isValidCoord(x, y, z)) return;
    this.metadata[this.getIndex(x, y, z)] = value;
  }
  
  /**
   * Get light level
   */
  getLight(x: number, y: number, z: number): number {
    if (!this.isValidCoord(x, y, z)) return 15;
    return this.light[this.getIndex(x, y, z)];
  }
  
  /**
   * Set light level
   */
  setLight(x: number, y: number, z: number, value: number): void {
    if (!this.isValidCoord(x, y, z)) return;
    this.light[this.getIndex(x, y, z)] = value;
  }
  
  /**
   * Check if mesh needs rebuild
   */
  isMeshDirty(): boolean {
    return this.meshDirty;
  }
  
  /**
   * Mark mesh as dirty
   */
  markMeshDirty(): void {
    this.meshDirty = true;
  }
  
  /**
   * Get cached mesh
   */
  getMesh(): ChunkMesh | null {
    return this.mesh;
  }
  
  /**
   * Set cached mesh
   */
  setMesh(mesh: ChunkMesh): void {
    this.mesh = mesh;
    this.meshDirty = false;
  }
  
  /**
   * Get raw block data (for serialization)
   */
  getBlockData(): Uint8Array {
    return this.blocks;
  }
  
  /**
   * Set raw block data (for deserialization)
   */
  setBlockData(data: Uint8Array): void {
    this.blocks = data;
    this.meshDirty = true;
  }
  
  /**
   * Fill chunk with block ID
   */
  fill(blockId: number): void {
    this.blocks.fill(blockId);
    this.meshDirty = true;
  }
  
  /**
   * Fill a layer with block ID
   */
  fillLayer(y: number, blockId: number): void {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        this.setBlock(x, y, z, blockId);
      }
    }
  }
}

/**
 * Chunk neighbor getter function type
 */
export type ChunkNeighborGetter = (x: number, z: number) => Chunk | null;

/**
 * Chunk mesher - generates mesh with proper CCW winding order
 */
export class ChunkMesher {
  /**
   * Generate mesh for a chunk
   * Uses greedy meshing for optimization
   */
  static generateMesh(
    chunk: Chunk,
    getNeighbor: ChunkNeighborGetter,
    getBlockTexture: (blockId: number, face: BlockFace) => [number, number]
  ): ChunkMesh {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    
    let vertexCount = 0;
    
    // Helper to get block from chunk or neighbor
    const getBlock = (x: number, y: number, z: number): number => {
      if (y < 0 || y >= CHUNK_HEIGHT) return 0;
      
      if (x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE) {
        return chunk.getBlock(x, y, z);
      }
      
      // Get from neighbor chunk
      const neighborX = x < 0 ? chunk.x - 1 : x >= CHUNK_SIZE ? chunk.x + 1 : chunk.x;
      const neighborZ = z < 0 ? chunk.z - 1 : z >= CHUNK_SIZE ? chunk.z + 1 : chunk.z;
      const neighbor = getNeighbor(neighborX, neighborZ);
      
      if (!neighbor) return 0;
      
      const localX = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const localZ = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      
      return neighbor.getBlock(localX, y, localZ);
    };
    
    // Helper to check if block is solid (opaque)
    const isSolid = (blockId: number): boolean => {
      return blockId > 0 && blockId !== 8 && blockId !== 9; // Exclude water
    };
    
    // Iterate through all blocks
    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let z = 0; z < CHUNK_SIZE; z++) {
        for (let x = 0; x < CHUNK_SIZE; x++) {
          const blockId = chunk.getBlock(x, y, z);
          
          if (blockId === 0) continue; // Skip air
          
          const worldX = chunk.worldX + x;
          const worldZ = chunk.worldZ + z;
          
          // Check each face
          const faces: Array<{ face: BlockFace; neighbor: [number, number, number] }> = [
            { face: 'top', neighbor: [x, y + 1, z] },
            { face: 'bottom', neighbor: [x, y - 1, z] },
            { face: 'north', neighbor: [x, y, z - 1] },
            { face: 'south', neighbor: [x, y, z + 1] },
            { face: 'west', neighbor: [x - 1, y, z] },
            { face: 'east', neighbor: [x + 1, y, z] }
          ];
          
          for (const { face, neighbor } of faces) {
            const neighborBlock = getBlock(neighbor[0], neighbor[1], neighbor[2]);
            
            // Only render face if neighbor is not solid
            if (!isSolid(neighborBlock)) {
              const faceData = BLOCK_FACES[face];
              const [uvX, uvY] = getBlockTexture(blockId, face);
              
              // Add 4 vertices for the face (CCW order)
              for (let i = 0; i < 4; i++) {
                const v = faceData.vertices[i];
                positions.push(
                  worldX + v[0],
                  y + v[1],
                  worldZ + v[2]
                );
                
                normals.push(...faceData.normal);
                
                const uv = faceData.uvs[i];
                uvs.push(
                  (uvX + uv[0]) / 16,
                  (uvY + uv[1]) / 16
                );
              }
              
              // Add 2 triangles (6 indices) for the face
              // CCW winding order
              indices.push(
                vertexCount, vertexCount + 1, vertexCount + 2,
                vertexCount, vertexCount + 2, vertexCount + 3
              );
              
              vertexCount += 4;
            }
          }
        }
      }
    }
    
    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint32Array(indices),
      vertexCount,
      indexCount: indices.length
    };
  }
  
  /**
   * Generate optimized greedy mesh
   * Combines adjacent faces of same block type
   */
  static generateGreedyMesh(
    chunk: Chunk,
    getNeighbor: ChunkNeighborGetter,
    getBlockTexture: (blockId: number, face: BlockFace) => [number, number]
  ): ChunkMesh {
    // For now, use simple meshing
    // Greedy meshing is more complex and will be added later
    return this.generateMesh(chunk, getNeighbor, getBlockTexture);
  }
}

/**
 * Utility functions for chunk coordinates
 */
export function worldToChunkCoord(worldCoord: number): number {
  return Math.floor(worldCoord / CHUNK_SIZE);
}

export function worldToLocalCoord(worldCoord: number): number {
  return ((worldCoord % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
}

export function chunkToWorldCoord(chunkCoord: number, localCoord: number): number {
  return chunkCoord * CHUNK_SIZE + localCoord;
}
