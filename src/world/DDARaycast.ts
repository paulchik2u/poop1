/**
 * DDA (Digital Differential Analyzer) Raycasting
 * Fast Voxel Traversal Algorithm for block selection and destruction
 * 
 * Reference: "A Fast Voxel Traversal Algorithm for Ray Tracing" by John Amanatides
 */

import { Vector3 } from '../core/math/Vector3';

/**
 * Ray intersection result
 */
export interface RaycastResult {
  hit: boolean;
  position: Vector3 | null;
  normal: Vector3 | null;
  blockX: number;
  blockY: number;
  blockZ: number;
  distance: number;
  face: 'top' | 'bottom' | 'north' | 'south' | 'east' | 'west' | null;
}

/**
 * Block getter function type
 */
export type BlockGetter = (x: number, y: number, z: number) => number;

/**
 * DDA Raycaster - Fast voxel traversal algorithm
 * Optimized for i5-2300 CPU (no unnecessary allocations)
 */
export class DDARaycaster {
  private static readonly MAX_DISTANCE = 1000.0;
  private static readonly EPSILON = 0.0001;
  
  /**
   * Cast a ray through the voxel world using DDA algorithm
   * 
   * @param origin - Ray origin point
   * @param direction - Ray direction (normalized)
   * @param getBlock - Function to get block ID at position
   * @param maxDistance - Maximum ray distance
   * @param solidBlocks - Set of block IDs considered solid
   */
  static cast(
    origin: Vector3,
    direction: Vector3,
    getBlock: BlockGetter,
    maxDistance: number = DDARaycaster.MAX_DISTANCE,
    solidBlocks: Set<number> = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  ): RaycastResult {
    // Initialize result
    const result: RaycastResult = {
      hit: false,
      position: null,
      normal: null,
      blockX: 0,
      blockY: 0,
      blockZ: 0,
      distance: 0,
      face: null
    };
    
    // Ensure direction is normalized
    const dir = direction.lengthSquared() > 0 
      ? direction.normalize() 
      : direction;
    
    // Current voxel coordinates
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    
    // Direction signs
    const stepX = dir.x >= 0 ? 1 : -1;
    const stepY = dir.y >= 0 ? 1 : -1;
    const stepZ = dir.z >= 0 ? 1 : -1;
    
    // Calculate tMax - distance to next voxel boundary
    let tMaxX, tMaxY, tMaxZ;
    
    if (Math.abs(dir.x) < DDARaycaster.EPSILON) {
      tMaxX = Infinity;
    } else {
      const nextX = stepX > 0 ? x + 1 : x;
      tMaxX = (nextX - origin.x) / dir.x;
    }
    
    if (Math.abs(dir.y) < DDARaycaster.EPSILON) {
      tMaxY = Infinity;
    } else {
      const nextY = stepY > 0 ? y + 1 : y;
      tMaxY = (nextY - origin.y) / dir.y;
    }
    
    if (Math.abs(dir.z) < DDARaycaster.EPSILON) {
      tMaxZ = Infinity;
    } else {
      const nextZ = stepZ > 0 ? z + 1 : z;
      tMaxZ = (nextZ - origin.z) / dir.z;
    }
    
    // Calculate tDelta - distance to cross one voxel
    const tDeltaX = Math.abs(dir.x) > DDARaycaster.EPSILON 
      ? 1.0 / Math.abs(dir.x) 
      : Infinity;
    const tDeltaY = Math.abs(dir.y) > DDARaycaster.EPSILON 
      ? 1.0 / Math.abs(dir.y) 
      : Infinity;
    const tDeltaZ = Math.abs(dir.z) > DDARaycaster.EPSILON 
      ? 1.0 / Math.abs(dir.z) 
      : Infinity;
    
    // Track which axis we last stepped in
    let lastAxis: 'x' | 'y' | 'z' = 'x';
    
    // DDA traversal
    let distance = 0;
    
    while (distance < maxDistance) {
      // Check current voxel
      const blockId = getBlock(x, y, z);
      
      if (solidBlocks.has(blockId)) {
        // Hit!
        result.hit = true;
        result.blockX = x;
        result.blockY = y;
        result.blockZ = z;
        result.distance = distance;
        
        // Calculate hit position
        result.position = origin.add(dir.multiplyScalar(distance));
        
        // Calculate normal based on last axis stepped
        switch (lastAxis) {
          case 'x':
            result.normal = new Vector3(-stepX, 0, 0);
            result.face = stepX > 0 ? 'west' : 'east';
            break;
          case 'y':
            result.normal = new Vector3(0, -stepY, 0);
            result.face = stepY > 0 ? 'bottom' : 'top';
            break;
          case 'z':
            result.normal = new Vector3(0, 0, -stepZ);
            result.face = stepZ > 0 ? 'north' : 'south';
            break;
        }
        
        return result;
      }
      
      // Step to next voxel
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          // Step in X
          distance = tMaxX;
          tMaxX += tDeltaX;
          x += stepX;
          lastAxis = 'x';
        } else {
          // Step in Z
          distance = tMaxZ;
          tMaxZ += tDeltaZ;
          z += stepZ;
          lastAxis = 'z';
        }
      } else {
        if (tMaxY < tMaxZ) {
          // Step in Y
          distance = tMaxY;
          tMaxY += tDeltaY;
          y += stepY;
          lastAxis = 'y';
        } else {
          // Step in Z
          distance = tMaxZ;
          tMaxZ += tDeltaZ;
          z += stepZ;
          lastAxis = 'z';
        }
      }
    }
    
    // No hit
    return result;
  }
  
  /**
   * Cast ray and return both hit block and adjacent block (for placement)
   */
  static castForInteraction(
    origin: Vector3,
    direction: Vector3,
    getBlock: BlockGetter,
    maxDistance: number = 5.0,
    solidBlocks: Set<number> = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  ): { hit: RaycastResult; adjacent: RaycastResult } {
    const hit = this.cast(origin, direction, getBlock, maxDistance, solidBlocks);
    
    const adjacent: RaycastResult = {
      hit: false,
      position: null,
      normal: null,
      blockX: 0,
      blockY: 0,
      blockZ: 0,
      distance: 0,
      face: null
    };
    
    if (hit.hit && hit.normal) {
      adjacent.hit = true;
      adjacent.blockX = hit.blockX + Math.round(hit.normal.x);
      adjacent.blockY = hit.blockY + Math.round(hit.normal.y);
      adjacent.blockZ = hit.blockZ + Math.round(hit.normal.z);
      adjacent.normal = hit.normal;
      adjacent.face = hit.face;
      adjacent.distance = hit.distance;
      adjacent.position = new Vector3(
        adjacent.blockX + 0.5,
        adjacent.blockY + 0.5,
        adjacent.blockZ + 0.5
      );
    }
    
    return { hit, adjacent };
  }
  
  /**
   * Check if ray intersects a specific block's AABB
   */
  static rayBoxIntersect(
    origin: Vector3,
    direction: Vector3,
    boxMin: Vector3,
    boxMax: Vector3
  ): { hit: boolean; tMin: number; tMax: number } {
    let tMin = -Infinity;
    let tMax = Infinity;
    
    // X axis
    if (Math.abs(direction.x) > DDARaycaster.EPSILON) {
      const t1 = (boxMin.x - origin.x) / direction.x;
      const t2 = (boxMax.x - origin.x) / direction.x;
      tMin = Math.max(tMin, Math.min(t1, t2));
      tMax = Math.min(tMax, Math.max(t1, t2));
    } else if (origin.x < boxMin.x || origin.x > boxMax.x) {
      return { hit: false, tMin: 0, tMax: 0 };
    }
    
    // Y axis
    if (Math.abs(direction.y) > DDARaycaster.EPSILON) {
      const t1 = (boxMin.y - origin.y) / direction.y;
      const t2 = (boxMax.y - origin.y) / direction.y;
      tMin = Math.max(tMin, Math.min(t1, t2));
      tMax = Math.min(tMax, Math.max(t1, t2));
    } else if (origin.y < boxMin.y || origin.y > boxMax.y) {
      return { hit: false, tMin: 0, tMax: 0 };
    }
    
    // Z axis
    if (Math.abs(direction.z) > DDARaycaster.EPSILON) {
      const t1 = (boxMin.z - origin.z) / direction.z;
      const t2 = (boxMax.z - origin.z) / direction.z;
      tMin = Math.max(tMin, Math.min(t1, t2));
      tMax = Math.min(tMax, Math.max(t1, t2));
    } else if (origin.z < boxMin.z || origin.z > boxMax.z) {
      return { hit: false, tMin: 0, tMax: 0 };
    }
    
    return {
      hit: tMax >= tMin && tMax >= 0,
      tMin: tMin > 0 ? tMin : tMax,
      tMax
    };
  }
  
  /**
   * Get all voxels along ray path (for line of sight checks)
   */
  static getVoxelsAlongRay(
    origin: Vector3,
    direction: Vector3,
    maxDistance: number
  ): Array<{ x: number; y: number; z: number; distance: number }> {
    const voxels: Array<{ x: number; y: number; z: number; distance: number }> = [];
    
    const dir = direction.normalize();
    
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    
    const stepX = dir.x >= 0 ? 1 : -1;
    const stepY = dir.y >= 0 ? 1 : -1;
    const stepZ = dir.z >= 0 ? 1 : -1;
    
    let tMaxX = Math.abs(dir.x) > DDARaycaster.EPSILON 
      ? ((stepX > 0 ? x + 1 : x) - origin.x) / dir.x 
      : Infinity;
    let tMaxY = Math.abs(dir.y) > DDARaycaster.EPSILON 
      ? ((stepY > 0 ? y + 1 : y) - origin.y) / dir.y 
      : Infinity;
    let tMaxZ = Math.abs(dir.z) > DDARaycaster.EPSILON 
      ? ((stepZ > 0 ? z + 1 : z) - origin.z) / dir.z 
      : Infinity;
    
    const tDeltaX = Math.abs(dir.x) > DDARaycaster.EPSILON 
      ? 1.0 / Math.abs(dir.x) 
      : Infinity;
    const tDeltaY = Math.abs(dir.y) > DDARaycaster.EPSILON 
      ? 1.0 / Math.abs(dir.y) 
      : Infinity;
    const tDeltaZ = Math.abs(dir.z) > DDARaycaster.EPSILON 
      ? 1.0 / Math.abs(dir.z) 
      : Infinity;
    
    let distance = 0;
    
    while (distance < maxDistance) {
      voxels.push({ x, y, z, distance });
      
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          distance = tMaxX;
          tMaxX += tDeltaX;
          x += stepX;
        } else {
          distance = tMaxZ;
          tMaxZ += tDeltaZ;
          z += stepZ;
        }
      } else {
        if (tMaxY < tMaxZ) {
          distance = tMaxY;
          tMaxY += tDeltaY;
          y += stepY;
        } else {
          distance = tMaxZ;
          tMaxZ += tDeltaZ;
          z += stepZ;
        }
      }
    }
    
    return voxels;
  }
}
