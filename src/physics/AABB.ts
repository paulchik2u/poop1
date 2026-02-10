/**
 * AABB (Axis-Aligned Bounding Box) Collision System
 * Frame-rate independent physics for voxel world
 */

import { Vector3 } from '../core/math/Vector3';

/**
 * Axis-Aligned Bounding Box
 */
export class AABB {
  public min: Vector3;
  public max: Vector3;
  
  constructor(minX: number, minY: number, minZ: number, 
              maxX: number, maxY: number, maxZ: number) {
    this.min = new Vector3(minX, minY, minZ);
    this.max = new Vector3(maxX, maxY, maxZ);
  }
  
  /**
   * Create AABB from center and half-extents
   */
  static fromCenterAndHalfExtents(center: Vector3, halfExtents: Vector3): AABB {
    return new AABB(
      center.x - halfExtents.x,
      center.y - halfExtents.y,
      center.z - halfExtents.z,
      center.x + halfExtents.x,
      center.y + halfExtents.y,
      center.z + halfExtents.z
    );
  }
  
  /**
   * Create AABB from position and size
   */
  static fromPositionAndSize(position: Vector3, width: number, height: number, depth: number): AABB {
    return new AABB(
      position.x,
      position.y,
      position.z,
      position.x + width,
      position.y + height,
      position.z + depth
    );
  }
  
  /**
   * Get center of AABB
   */
  getCenter(): Vector3 {
    return new Vector3(
      (this.min.x + this.max.x) / 2,
      (this.min.y + this.max.y) / 2,
      (this.min.z + this.max.z) / 2
    );
  }
  
  /**
   * Get half-extents
   */
  getHalfExtents(): Vector3 {
    return new Vector3(
      (this.max.x - this.min.x) / 2,
      (this.max.y - this.min.y) / 2,
      (this.max.z - this.min.z) / 2
    );
  }
  
  /**
   * Get size
   */
  getSize(): Vector3 {
    return new Vector3(
      this.max.x - this.min.x,
      this.max.y - this.min.y,
      this.max.z - this.min.z
    );
  }
  
  /**
   * Expand AABB by amount in all directions
   */
  expand(amount: number): AABB {
    return new AABB(
      this.min.x - amount,
      this.min.y - amount,
      this.min.z - amount,
      this.max.x + amount,
      this.max.y + amount,
      this.max.z + amount
    );
  }
  
  /**
   * Translate AABB by offset
   */
  translate(offset: Vector3): AABB {
    return new AABB(
      this.min.x + offset.x,
      this.min.y + offset.y,
      this.min.z + offset.z,
      this.max.x + offset.x,
      this.max.y + offset.y,
      this.max.z + offset.z
    );
  }
  
  /**
   * Check if point is inside AABB
   */
  containsPoint(point: Vector3): boolean {
    return (
      point.x >= this.min.x && point.x <= this.max.x &&
      point.y >= this.min.y && point.y <= this.max.y &&
      point.z >= this.min.z && point.z <= this.max.z
    );
  }
  
  /**
   * Check if intersects with another AABB
   */
  intersects(other: AABB): boolean {
    return (
      this.min.x < other.max.x && this.max.x > other.min.x &&
      this.min.y < other.max.y && this.max.y > other.min.y &&
      this.min.z < other.max.z && this.max.z > other.min.z
    );
  }
  
  /**
   * Get intersection depth with another AABB
   */
  getIntersectionDepth(other: AABB): Vector3 {
    const depth = new Vector3();
    
    // Calculate overlap on each axis
    const overlapX1 = this.max.x - other.min.x;
    const overlapX2 = other.max.x - this.min.x;
    const overlapY1 = this.max.y - other.min.y;
    const overlapY2 = other.max.y - this.min.y;
    const overlapZ1 = this.max.z - other.min.z;
    const overlapZ2 = other.max.z - this.min.z;
    
    // Choose minimum overlap direction
    depth.x = overlapX1 < overlapX2 ? -overlapX1 : overlapX2;
    depth.y = overlapY1 < overlapY2 ? -overlapY1 : overlapY2;
    depth.z = overlapZ1 < overlapZ2 ? -overlapZ1 : overlapZ2;
    
    return depth;
  }
  
  /**
   * Clone AABB
   */
  clone(): AABB {
    return new AABB(
      this.min.x, this.min.y, this.min.z,
      this.max.x, this.max.y, this.max.z
    );
  }
  
  /**
   * Convert to string for debugging
   */
  toString(): string {
    return `AABB(min: ${this.min.toString()}, max: ${this.max.toString()})`;
  }
}

/**
 * Block getter function type
 */
export type BlockSolidChecker = (x: number, y: number, z: number) => boolean;

/**
 * Physics body for collision detection
 */
export interface PhysicsBody {
  position: Vector3;
  velocity: Vector3;
  aabb: AABB;
  onGround: boolean;
  isColliding: boolean;
}

/**
 * Collision result
 */
export interface CollisionResult {
  collided: boolean;
  position: Vector3;
  velocity: Vector3;
  normal: Vector3 | null;
  onGround: boolean;
}

/**
 * Voxel Collision System
 * Frame-rate independent with step-up logic
 */
export class VoxelCollisionSystem {
  private static readonly STEP_HEIGHT = 1.0; // Maximum height to step up
  private static readonly GRAVITY = -32.0;   // Gravity acceleration
  private static readonly TERMINAL_VELOCITY = -78.4;
  private static readonly COLLISION_EPSILON = 0.001;
  
  /**
   * Check if a block at position is solid
   */
  private static isBlockSolid(
    x: number, 
    y: number, 
    z: number, 
    isSolid: BlockSolidChecker
  ): boolean {
    return isSolid(Math.floor(x), Math.floor(y), Math.floor(z));
  }
  
  /**
   * Get all blocks that intersect with AABB
   */
  private static getIntersectingBlocks(aabb: AABB): Vector3[] {
    const blocks: Vector3[] = [];
    
    const minX = Math.floor(aabb.min.x);
    const maxX = Math.floor(aabb.max.x);
    const minY = Math.floor(aabb.min.y);
    const maxY = Math.floor(aabb.max.y);
    const minZ = Math.floor(aabb.min.z);
    const maxZ = Math.floor(aabb.max.z);
    
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          blocks.push(new Vector3(x, y, z));
        }
      }
    }
    
    return blocks;
  }
  
  /**
   * Check if AABB collides with any solid blocks
   */
  private static checkCollision(
    aabb: AABB, 
    isSolid: BlockSolidChecker
  ): boolean {
    const blocks = this.getIntersectingBlocks(aabb);
    
    for (const block of blocks) {
      if (this.isBlockSolid(block.x, block.y, block.z, isSolid)) {
        const blockAABB = new AABB(
          block.x, block.y, block.z,
          block.x + 1, block.y + 1, block.z + 1
        );
        
        if (aabb.intersects(blockAABB)) {
          return true;
        }
      }
    }
    
    return false;
  }
  
  /**
   * Resolve collision and return corrected position
   * Frame-rate independent sweep collision
   */
  static resolveCollision(
    position: Vector3,
    velocity: Vector3,
    aabb: AABB,
    isSolid: BlockSolidChecker,
    deltaTime: number
  ): CollisionResult {
    const result: CollisionResult = {
      collided: false,
      position: position.clone(),
      velocity: velocity.clone(),
      normal: null,
      onGround: false
    };
    
    // Apply gravity (frame-rate independent)
    result.velocity.y += this.GRAVITY * deltaTime;
    result.velocity.y = Math.max(result.velocity.y, this.TERMINAL_VELOCITY);
    
    // Calculate displacement
    const displacement = result.velocity.multiplyScalar(deltaTime);
    
    // Move on each axis separately (swept collision)
    
    // X axis
    const xAABB = aabb.translate(new Vector3(result.position.x + displacement.x, result.position.y, result.position.z));
    if (this.checkCollision(xAABB, isSolid)) {
      result.collided = true;
      result.velocity.x = 0;
    } else {
      result.position.x += displacement.x;
    }
    
    // Y axis (with step-up logic)
    const yDisplacement = displacement.y;
    const yAABB = aabb.translate(new Vector3(result.position.x, result.position.y + yDisplacement, result.position.z));
    
    if (this.checkCollision(yAABB, isSolid)) {
      result.collided = true;
      
      if (yDisplacement < 0) {
        // Hit ground - snap to block top
        result.onGround = true;
        result.position.y = Math.floor(result.position.y + yDisplacement) + 1 + this.COLLISION_EPSILON;
      } else {
        // Hit ceiling
        result.position.y = Math.floor(result.position.y + yDisplacement + aabb.max.y - aabb.min.y) - (aabb.max.y - aabb.min.y) - this.COLLISION_EPSILON;
      }
      
      result.velocity.y = 0;
    } else {
      result.position.y += yDisplacement;
    }
    
    // Z axis
    const zAABB = aabb.translate(new Vector3(result.position.x, result.position.y, result.position.z + displacement.z));
    if (this.checkCollision(zAABB, isSolid)) {
      result.collided = true;
      result.velocity.z = 0;
    } else {
      result.position.z += displacement.z;
    }
    
    // Check if on ground
    const groundCheckAABB = aabb.translate(new Vector3(
      result.position.x, 
      result.position.y - this.COLLISION_EPSILON * 2, 
      result.position.z
    ));
    result.onGround = this.checkCollision(groundCheckAABB, isSolid);
    
    return result;
  }
  
  /**
   * Step-up collision resolution for stairs-like terrain
   * Tries to step up before resolving collision
   */
  static resolveCollisionWithStepUp(
    position: Vector3,
    velocity: Vector3,
    aabb: AABB,
    isSolid: BlockSolidChecker,
    deltaTime: number
  ): CollisionResult {
    // First try normal collision
    let result = this.resolveCollision(position, velocity, aabb, isSolid, deltaTime);
    
    // If horizontal collision detected, try step-up
    if ((result.collided && (velocity.x !== 0 || velocity.z !== 0)) && !result.onGround) {
      const horizontalCollision = result.collided && result.velocity.x === 0 || result.velocity.z === 0;
      
      if (horizontalCollision) {
        // Try stepping up
        const stepUpPosition = position.clone();
        stepUpPosition.y += this.STEP_HEIGHT;
        
        const stepUpResult = this.resolveCollision(
          stepUpPosition, 
          velocity, 
          aabb, 
          isSolid, 
          deltaTime
        );
        
        // If step-up successful and we're on ground, use it
        if (stepUpResult.onGround && !stepUpResult.collided) {
          stepUpResult.position.y -= this.STEP_HEIGHT;
          
          // Verify we can stand at this position
          const standCheckAABB = aabb.translate(stepUpResult.position);
          if (!this.checkCollision(standCheckAABB, isSolid)) {
            return stepUpResult;
          }
        }
      }
    }
    
    return result;
  }
  
  /**
   * Check if entity can fit at position
   */
  static canFitAt(
    position: Vector3,
    aabb: AABB,
    isSolid: BlockSolidChecker
  ): boolean {
    const testAABB = aabb.translate(position);
    return !this.checkCollision(testAABB, isSolid);
  }
  
  /**
   * Get all colliding blocks for an AABB
   */
  static getCollidingBlocks(
    aabb: AABB,
    isSolid: BlockSolidChecker
  ): Vector3[] {
    const colliding: Vector3[] = [];
    const blocks = this.getIntersectingBlocks(aabb);
    
    for (const block of blocks) {
      if (this.isBlockSolid(block.x, block.y, block.z, isSolid)) {
        const blockAABB = new AABB(
          block.x, block.y, block.z,
          block.x + 1, block.y + 1, block.z + 1
        );
        
        if (aabb.intersects(blockAABB)) {
          colliding.push(block);
        }
      }
    }
    
    return colliding;
  }
}

/**
 * Player-specific collision constants
 */
export const PLAYER_AABB = new AABB(
  -0.3, 0, -0.3,      // Min (feet at y=0)
  0.3, 1.8, 0.3       // Max (1.8 blocks tall)
);

export const PLAYER_EYE_HEIGHT = 1.62;
