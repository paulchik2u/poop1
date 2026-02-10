/**
 * Entity AI System - A* Pathfinding and State Machine
 */

import { Vector3 } from '../core/math/Vector3';
import { Component, ComponentConstructor } from '../core/ecs/Component';

// ============= PATHFINDING (A*) =============

interface PathNode {
  x: number;
  y: number;
  z: number;
  g: number; // Cost from start
  h: number; // Heuristic to goal
  f: number; // Total cost
  parent: PathNode | null;
}

/**
 * A* Pathfinder for voxel world
 */
export class AStarPathfinder {
  private readonly MAX_NODES = 1000;
  
  constructor(
    private isWalkable: (x: number, y: number, z: number) => boolean
  ) {}
  
  /**
   * Find path from start to goal
   */
  findPath(start: Vector3, goal: Vector3): Vector3[] {
    const startNode: PathNode = {
      x: Math.floor(start.x),
      y: Math.floor(start.y),
      z: Math.floor(start.z),
      g: 0,
      h: this.heuristic(start, goal),
      f: 0,
      parent: null
    };
    startNode.f = startNode.h;
    
    const openList: PathNode[] = [startNode];
    const closedSet = new Set<string>();
    const openSet = new Set<string>();
    openSet.add(this.key(startNode.x, startNode.y, startNode.z));
    
    let iterations = 0;
    
    while (openList.length > 0 && iterations < this.MAX_NODES) {
      iterations++;
      
      // Get node with lowest f
      openList.sort((a, b) => a.f - b.f);
      const current = openList.shift()!;
      const currentKey = this.key(current.x, current.y, current.z);
      
      // Check if reached goal
      if (current.x === Math.floor(goal.x) && 
          current.y === Math.floor(goal.y) && 
          current.z === Math.floor(goal.z)) {
        return this.reconstructPath(current);
      }
      
      closedSet.add(currentKey);
      
      // Check neighbors (26 directions + jumps)
      const neighbors = this.getNeighbors(current);
      
      for (const neighbor of neighbors) {
        const neighborKey = this.key(neighbor.x, neighbor.y, neighbor.z);
        
        if (closedSet.has(neighborKey)) continue;
        
        const tentativeG = current.g + this.distance(current, neighbor);
        
        let neighborNode = openList.find(n => 
          n.x === neighbor.x && n.y === neighbor.y && n.z === neighbor.z
        );
        
        if (!neighborNode) {
          neighborNode = {
            x: neighbor.x,
            y: neighbor.y,
            z: neighbor.z,
            g: tentativeG,
            h: this.heuristic(new Vector3(neighbor.x, neighbor.y, neighbor.z), goal),
            f: 0,
            parent: current
          };
          neighborNode.f = neighborNode.g + neighborNode.h;
          openList.push(neighborNode);
          openSet.add(neighborKey);
        } else if (tentativeG < neighborNode.g) {
          neighborNode.g = tentativeG;
          neighborNode.f = neighborNode.g + neighborNode.h;
          neighborNode.parent = current;
        }
      }
    }
    
    return []; // No path found
  }
  
  private getNeighbors(node: PathNode): PathNode[] {
    const neighbors: PathNode[] = [];
    
    // 26 directions
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          
          const nx = node.x + dx;
          const ny = node.y + dy;
          const nz = node.z + dz;
          
          // Check if can move there
          if (this.canMoveTo(node.x, node.y, node.z, nx, ny, nz)) {
            neighbors.push({ x: nx, y: ny, z: nz, g: 0, h: 0, f: 0, parent: null });
          }
        }
      }
    }
    
    return neighbors;
  }
  
  private canMoveTo(fx: number, fy: number, fz: number, tx: number, ty: number, tz: number): boolean {
    // Check destination is walkable (air with solid ground)
    if (this.isWalkable(tx, ty, tz)) return false;
    if (!this.isWalkable(tx, ty - 1, tz)) return false; // Need ground
    
    // Check if can fit (2 blocks tall)
    if (this.isWalkable(tx, ty + 1, tz)) return false;
    
    // Check horizontal movement
    if (fx !== tx && fz !== tz) {
      // Diagonal - check corners
      if (this.isWalkable(tx, fy, fz) || this.isWalkable(fx, fy, tz)) return false;
    }
    
    return true;
  }
  
  private heuristic(a: Vector3, b: Vector3): number {
    // Manhattan distance with diagonal adjustment
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    const dz = Math.abs(a.z - b.z);
    return dx + dy + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  }
  
  private distance(a: PathNode, b: PathNode): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  
  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }
  
  private reconstructPath(node: PathNode): Vector3[] {
    const path: Vector3[] = [];
    let current: PathNode | null = node;
    
    while (current) {
      path.unshift(new Vector3(current.x + 0.5, current.y, current.z + 0.5));
      current = current.parent;
    }
    
    return path;
  }
}

// ============= STATE MACHINE =============

/**
 * AI State types
 */
export enum AIState {
  IDLE = 'idle',
  WANDER = 'wander',
  FOLLOW = 'follow',
  FLEE = 'flee',
  ATTACK = 'attack',
  EAT = 'eat',
  BREED = 'breed',
  DEAD = 'dead'
}

/**
 * State transition condition
 */
type StateCondition = () => boolean;

/**
 * State machine state
 */
interface StateNode {
  state: AIState;
  onEnter?: () => void;
  onUpdate?: (deltaTime: number) => void;
  onExit?: () => void;
  transitions: Array<{ condition: StateCondition; target: AIState }>;
}

/**
 * Finite State Machine for AI
 */
export class StateMachine {
  private states: Map<AIState, StateNode> = new Map();
  private currentState: AIState = AIState.IDLE;
  private stateTime: number = 0;
  
  addState(node: StateNode): void {
    this.states.set(node.state, node);
  }
  
  setState(state: AIState): void {
    if (this.currentState === state) return;
    
    const oldNode = this.states.get(this.currentState);
    oldNode?.onExit?.();
    
    this.currentState = state;
    this.stateTime = 0;
    
    const newNode = this.states.get(state);
    newNode?.onEnter?.();
  }
  
  update(deltaTime: number): void {
    const node = this.states.get(this.currentState);
    if (!node) return;
    
    this.stateTime += deltaTime;
    
    // Check transitions
    for (const transition of node.transitions) {
      if (transition.condition()) {
        this.setState(transition.target);
        return;
      }
    }
    
    // Update current state
    node.onUpdate?.(deltaTime);
  }
  
  getState(): AIState {
    return this.currentState;
  }
  
  getStateTime(): number {
    return this.stateTime;
  }
}

// ============= ENTITY COMPONENTS =============

/**
 * Transform component
 */
export class TransformComponent extends Component {
  static readonly COMPONENT_ID = 1;
  
  position: Vector3 = new Vector3();
  rotation: Vector3 = new Vector3();
  scale: Vector3 = new Vector3(1, 1, 1);
  
  reset(): void {
    super.reset();
    this.position.set(0, 0, 0);
    this.rotation.set(0, 0, 0);
    this.scale.set(1, 1, 1);
  }
}

/**
 * Velocity component
 */
export class VelocityComponent extends Component {
  static readonly COMPONENT_ID = 2;
  
  velocity: Vector3 = new Vector3();
  maxSpeed: number = 5;
  
  reset(): void {
    super.reset();
    this.velocity.set(0, 0, 0);
    this.maxSpeed = 5;
  }
}

/**
 * AI component
 */
export class AIComponent extends Component {
  static readonly COMPONENT_ID = 3;
  
  stateMachine: StateMachine = new StateMachine();
  pathfinder: AStarPathfinder | null = null;
  currentPath: Vector3[] = [];
  pathIndex: number = 0;
  target: Vector3 | null = null;
  targetEntity: number = 0;
  aggroRange: number = 16;
  attackRange: number = 2;
  fleeHealth: number = 0.3;
  
  reset(): void {
    super.reset();
    this.currentPath = [];
    this.pathIndex = 0;
    this.target = null;
    this.targetEntity = 0;
  }
}

/**
 * Health component
 */
export class HealthComponent extends Component {
  static readonly COMPONENT_ID = 4;
  
  current: number = 100;
  max: number = 100;
  regenRate: number = 0;
  
  get percent(): number {
    return this.current / this.max;
  }
  
  damage(amount: number): void {
    this.current = Math.max(0, this.current - amount);
  }
  
  heal(amount: number): void {
    this.current = Math.min(this.max, this.current + amount);
  }
  
  reset(): void {
    super.reset();
    this.current = 100;
    this.max = 100;
    this.regenRate = 0;
  }
}

/**
 * Entity type enum
 */
export enum EntityType {
  PLAYER = 'player',
  PIG = 'pig',
  COW = 'cow',
  SHEEP = 'sheep',
  CHICKEN = 'chicken',
  ZOMBIE = 'zombie',
  SKELETON = 'skeleton',
  SPIDER = 'spider',
  CREEPER = 'creeper',
  ENDERMAN = 'enderman'
}

/**
 * Entity type component
 */
export class EntityTypeComponent extends Component {
  static readonly COMPONENT_ID = 5;
  
  type: EntityType = EntityType.PIG;
  hostile: boolean = false;
  passive: boolean = true;
  
  reset(): void {
    super.reset();
    this.type = EntityType.PIG;
    this.hostile = false;
    this.passive = true;
  }
}

// ============= ENTITY PRESETS =============

export const ENTITY_PRESETS: Record<EntityType, Partial<{
  health: number;
  speed: number;
  hostile: boolean;
  aggroRange: number;
  attackDamage: number;
}>> = {
  [EntityType.PLAYER]: { health: 20, speed: 4.3 },
  [EntityType.PIG]: { health: 10, speed: 2 },
  [EntityType.COW]: { health: 10, speed: 2 },
  [EntityType.SHEEP]: { health: 8, speed: 2.5 },
  [EntityType.CHICKEN]: { health: 4, speed: 3 },
  [EntityType.ZOMBIE]: { health: 20, speed: 2.5, hostile: true, aggroRange: 40, attackDamage: 3 },
  [EntityType.SKELETON]: { health: 20, speed: 2, hostile: true, aggroRange: 16, attackDamage: 2 },
  [EntityType.SPIDER]: { health: 16, speed: 3, hostile: true, aggroRange: 16, attackDamage: 2 },
  [EntityType.CREEPER]: { health: 20, speed: 2, hostile: true, aggroRange: 16, attackDamage: 15 },
  [EntityType.ENDERMAN]: { health: 40, speed: 4, hostile: true, aggroRange: 64, attackDamage: 7 }
};
