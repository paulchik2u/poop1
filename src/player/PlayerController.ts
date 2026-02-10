/**
 * Player Controller - First-person player movement and interaction
 * Frame-rate independent physics
 */

import { Vector3 } from '../core/math/Vector3';
import { Matrix4 } from '../core/math/Matrix4';
import { Quaternion } from '../core/math/Quaternion';
import { AABB, VoxelCollisionSystem, PLAYER_AABB, PLAYER_EYE_HEIGHT } from '../physics/AABB';
import { DDARaycast, RaycastResult } from '../world/DDARaycast';

/**
 * Player input state
 */
export interface PlayerInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sprint: boolean;
  sneak: boolean;
  mouseDeltaX: number;
  mouseDeltaY: number;
  leftClick: boolean;
  rightClick: boolean;
}

/**
 * Player configuration
 */
export interface PlayerConfig {
  walkSpeed: number;
  sprintSpeed: number;
  sneakSpeed: number;
  jumpVelocity: number;
  mouseSensitivity: number;
  maxPitch: number;
  reachDistance: number;
}

/**
 * Default player configuration
 */
export const DEFAULT_PLAYER_CONFIG: PlayerConfig = {
  walkSpeed: 4.317,      // Blocks per second (Minecraft default)
  sprintSpeed: 5.612,
  sneakSpeed: 1.3,
  jumpVelocity: 8.5,     // Initial jump velocity
  mouseSensitivity: 0.1,
  maxPitch: Math.PI / 2 - 0.01,
  reachDistance: 5.0
};

/**
 * Block getter/setter interface
 */
export interface BlockAccessor {
  getBlock(x: number, y: number, z: number): number;
  setBlock(x: number, y: number, z: number, blockId: number): void;
  isSolid(x: number, y: number, z: number): boolean;
}

/**
 * Player state
 */
export interface PlayerState {
  position: Vector3;
  velocity: Vector3;
  rotation: Quaternion;
  yaw: number;
  pitch: number;
  onGround: boolean;
  isSprinting: boolean;
  isSneaking: boolean;
  selectedBlock: number;
  targetedBlock: RaycastResult | null;
}

/**
 * First-person player controller
 */
export class PlayerController {
  private config: PlayerConfig;
  private state: PlayerState;
  private input: PlayerInput;
  
  // Temporary vectors for calculations (avoid allocations)
  private readonly _moveDir: Vector3 = new Vector3();
  private readonly _forward: Vector3 = new Vector3();
  private readonly _right: Vector3 = new Vector3();
  
  constructor(
    config: Partial<PlayerConfig> = {},
    startPosition: Vector3 = new Vector3(0, 80, 0)
  ) {
    this.config = { ...DEFAULT_PLAYER_CONFIG, ...config };
    
    this.state = {
      position: startPosition.clone(),
      velocity: new Vector3(0, 0, 0),
      rotation: Quaternion.IDENTITY.clone(),
      yaw: 0,
      pitch: 0,
      onGround: false,
      isSprinting: false,
      isSneaking: false,
      selectedBlock: 1,
      targetedBlock: null
    };
    
    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
      sprint: false,
      sneak: false,
      mouseDeltaX: 0,
      mouseDeltaY: 0,
      leftClick: false,
      rightClick: false
    };
  }
  
  /**
   * Get current player state
   */
  getState(): Readonly<PlayerState> {
    return this.state;
  }
  
  /**
   * Get player eye position
   */
  getEyePosition(): Vector3 {
    return new Vector3(
      this.state.position.x,
      this.state.position.y + PLAYER_EYE_HEIGHT,
      this.state.position.z
    );
  }
  
  /**
   * Get player look direction
   */
  getLookDirection(): Vector3 {
    return new Vector3(
      -Math.sin(this.state.yaw) * Math.cos(this.state.pitch),
      -Math.sin(this.state.pitch),
      -Math.cos(this.state.yaw) * Math.cos(this.state.pitch)
    );
  }
  
  /**
   * Get view matrix for camera
   */
  getViewMatrix(): Matrix4 {
    const eye = this.getEyePosition();
    const target = eye.add(this.getLookDirection());
    return Matrix4.lookAt(eye, target, Vector3.UP);
  }
  
  /**
   * Set input state
   */
  setInput(input: Partial<PlayerInput>): void {
    Object.assign(this.input, input);
  }
  
  /**
   * Reset mouse deltas after processing
   */
  resetMouseDeltas(): void {
    this.input.mouseDeltaX = 0;
    this.input.mouseDeltaY = 0;
  }
  
  /**
   * Update player physics and movement
   * Frame-rate independent
   */
  update(
    deltaTime: number,
    blockAccessor: BlockAccessor
  ): void {
    // Update rotation from mouse input
    this.updateRotation(deltaTime);
    
    // Calculate movement direction
    this.calculateMoveDirection();
    
    // Apply movement velocity
    this.applyMovementVelocity();
    
    // Apply physics and collision
    this.applyPhysics(deltaTime, blockAccessor);
    
    // Update targeted block
    this.updateTargetedBlock(blockAccessor);
    
    // Handle block interaction
    this.handleBlockInteraction(blockAccessor);
  }
  
  /**
   * Update rotation from mouse input
   */
  private updateRotation(_deltaTime: number): void {
    const sensitivity = this.config.mouseSensitivity;
    
    // Update yaw (horizontal rotation)
    this.state.yaw -= this.input.mouseDeltaX * sensitivity;
    
    // Normalize yaw to 0-2PI
    while (this.state.yaw < 0) this.state.yaw += Math.PI * 2;
    while (this.state.yaw >= Math.PI * 2) this.state.yaw -= Math.PI * 2;
    
    // Update pitch (vertical rotation) with clamping
    this.state.pitch -= this.input.mouseDeltaY * sensitivity;
    this.state.pitch = Math.max(-this.config.maxPitch, Math.min(this.config.maxPitch, this.state.pitch));
    
    // Update rotation quaternion
    this.state.rotation = Quaternion.fromEulerAngles(0, this.state.yaw, 0);
  }
  
  /**
   * Calculate movement direction from input
   */
  private calculateMoveDirection(): void {
    // Calculate forward and right vectors (on XZ plane)
    this._forward.set(
      -Math.sin(this.state.yaw),
      0,
      -Math.cos(this.state.yaw)
    );
    
    this._right.set(
      Math.cos(this.state.yaw),
      0,
      -Math.sin(this.state.yaw)
    );
    
    // Calculate movement direction
    this._moveDir.set(0, 0, 0);
    
    if (this.input.forward) this._moveDir.addInPlace(this._forward);
    if (this.input.backward) this._moveDir.subtractInPlace(this._forward);
    if (this.input.right) this._moveDir.addInPlace(this._right);
    if (this.input.left) this._moveDir.subtractInPlace(this._right);
    
    // Normalize if moving
    if (this._moveDir.lengthSquared() > 0) {
      this._moveDir.normalizeInPlace();
    }
  }
  
  /**
   * Apply movement velocity based on input
   */
  private applyMovementVelocity(): void {
    // Determine speed
    let speed = this.config.walkSpeed;
    
    if (this.input.sprint && this.input.forward) {
      speed = this.config.sprintSpeed;
      this.state.isSprinting = true;
    } else {
      this.state.isSprinting = false;
    }
    
    if (this.input.sneak) {
      speed = this.config.sneakSpeed;
      this.state.isSneaking = true;
    } else {
      this.state.isSneaking = false;
    }
    
    // Apply horizontal velocity
    this.state.velocity.x = this._moveDir.x * speed;
    this.state.velocity.z = this._moveDir.z * speed;
    
    // Jump if on ground
    if (this.input.jump && this.state.onGround) {
      this.state.velocity.y = this.config.jumpVelocity;
      this.state.onGround = false;
    }
  }
  
  /**
   * Apply physics with collision detection
   */
  private applyPhysics(deltaTime: number, blockAccessor: BlockAccessor): void {
    const isSolid = (x: number, y: number, z: number) => blockAccessor.isSolid(x, y, z);
    
    const result = VoxelCollisionSystem.resolveCollisionWithStepUp(
      this.state.position,
      this.state.velocity,
      PLAYER_AABB,
      isSolid,
      deltaTime
    );
    
    this.state.position = result.position;
    this.state.velocity = result.velocity;
    this.state.onGround = result.onGround;
  }
  
  /**
   * Update targeted block using DDA raycast
   */
  private updateTargetedBlock(blockAccessor: BlockAccessor): void {
    const eye = this.getEyePosition();
    const dir = this.getLookDirection();
    
    const getBlock = (x: number, y: number, z: number) => blockAccessor.getBlock(x, y, z);
    
    // Create set of solid blocks
    const solidBlocks = new Set<number>();
    for (let i = 1; i <= 200; i++) {
      solidBlocks.add(i);
    }
    // Exclude water and other non-solid blocks
    solidBlocks.delete(8);  // Water
    solidBlocks.delete(9);  // Still water
    
    const result = DDARaycast.cast(
      eye,
      dir,
      getBlock,
      this.config.reachDistance,
      solidBlocks
    );
    
    this.state.targetedBlock = result;
  }
  
  /**
   * Handle block breaking and placing
   */
  private handleBlockInteraction(blockAccessor: BlockAccessor): void {
    if (!this.state.targetedBlock || !this.state.targetedBlock.hit) {
      return;
    }
    
    // Break block (left click)
    if (this.input.leftClick) {
      const { blockX, blockY, blockZ } = this.state.targetedBlock;
      blockAccessor.setBlock(blockX, blockY, blockZ, 0);
      this.input.leftClick = false; // Consume input
    }
    
    // Place block (right click)
    if (this.input.rightClick) {
      const eye = this.getEyePosition();
      const dir = this.getLookDirection();
      const getBlock = (x: number, y: number, z: number) => blockAccessor.getBlock(x, y, z);
      
      const solidBlocks = new Set<number>();
      for (let i = 1; i <= 200; i++) solidBlocks.add(i);
      solidBlocks.delete(8);
      solidBlocks.delete(9);
      
      const { adjacent } = DDARaycast.castForInteraction(
        eye,
        dir,
        getBlock,
        this.config.reachDistance,
        solidBlocks
      );
      
      if (adjacent.hit) {
        // Check if player isn't standing there
        const playerAABB = PLAYER_AABB.translate(this.state.position);
        const blockAABB = new AABB(
          adjacent.blockX, adjacent.blockY, adjacent.blockZ,
          adjacent.blockX + 1, adjacent.blockY + 1, adjacent.blockZ + 1
        );
        
        if (!playerAABB.intersects(blockAABB)) {
          blockAccessor.setBlock(
            adjacent.blockX,
            adjacent.blockY,
            adjacent.blockZ,
            this.state.selectedBlock
          );
        }
      }
      
      this.input.rightClick = false; // Consume input
    }
  }
  
  /**
   * Set selected block for placing
   */
  setSelectedBlock(blockId: number): void {
    this.state.selectedBlock = blockId;
  }
  
  /**
   * Teleport player to position
   */
  teleport(position: Vector3): void {
    this.state.position = position.clone();
    this.state.velocity.set(0, 0, 0);
  }
  
  /**
   * Get player AABB at current position
   */
  getAABB(): AABB {
    return PLAYER_AABB.translate(this.state.position);
  }
}

/**
 * Input manager for player controller
 */
export class PlayerInputManager {
  private controller: PlayerController;
  private canvas: HTMLCanvasElement | null = null;
  private isPointerLocked: boolean = false;
  
  // Key bindings
  private keyBindings: Map<string, keyof PlayerInput> = new Map([
    ['KeyW', 'forward'],
    ['KeyS', 'backward'],
    ['KeyA', 'left'],
    ['KeyD', 'right'],
    ['Space', 'jump'],
    ['ShiftLeft', 'sprint'],
    ['ShiftRight', 'sprint'],
    ['ControlLeft', 'sneak'],
    ['ControlRight', 'sneak']
  ]);
  
  constructor(controller: PlayerController) {
    this.controller = controller;
  }
  
  /**
   * Attach to canvas for pointer lock
   */
  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    
    // Keyboard events
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    
    // Mouse events
    canvas.addEventListener('click', this.onCanvasClick);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('mouseup', this.onMouseUp);
  }
  
  /**
   * Detach from canvas
   */
  detach(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    
    if (this.canvas) {
      this.canvas.removeEventListener('click', this.onCanvasClick);
      this.canvas.removeEventListener('mousedown', this.onMouseDown);
      this.canvas.removeEventListener('mouseup', this.onMouseUp);
    }
    
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    
    this.canvas = null;
  }
  
  private onKeyDown = (e: KeyboardEvent): void => {
    const action = this.keyBindings.get(e.code);
    if (action) {
      this.controller.setInput({ [action]: true });
      e.preventDefault();
    }
  };
  
  private onKeyUp = (e: KeyboardEvent): void => {
    const action = this.keyBindings.get(e.code);
    if (action) {
      this.controller.setInput({ [action]: false });
      e.preventDefault();
    }
  };
  
  private onCanvasClick = (): void => {
    if (this.canvas && !this.isPointerLocked) {
      this.canvas.requestPointerLock();
    }
  };
  
  private onPointerLockChange = (): void => {
    this.isPointerLocked = document.pointerLockElement === this.canvas;
  };
  
  private onMouseMove = (e: MouseEvent): void => {
    if (this.isPointerLocked) {
      this.controller.setInput({
        mouseDeltaX: e.movementX,
        mouseDeltaY: e.movementY
      });
    }
  };
  
  private onMouseDown = (e: MouseEvent): void => {
    if (!this.isPointerLocked) return;
    
    if (e.button === 0) {
      this.controller.setInput({ leftClick: true });
    } else if (e.button === 2) {
      this.controller.setInput({ rightClick: true });
    }
  };
  
  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.controller.setInput({ leftClick: false });
    } else if (e.button === 2) {
      this.controller.setInput({ rightClick: false });
    }
  };
}
