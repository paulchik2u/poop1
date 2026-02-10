/**
 * Entity Component System (ECS) - Core Types
 * A high-performance, type-safe ECS implementation for game development
 */

/**
 * Entity is a unique identifier for a game object
 * Uses bigint for virtually unlimited entities
 */
export type Entity = number;

/**
 * Component ID type
 */
export type ComponentId = number;

/**
 * Component class constructor type
 */
export interface ComponentConstructor<T extends Component = Component> {
  new (): T;
  readonly COMPONENT_ID: ComponentId;
}

/**
 * Base component class
 * All components must extend this class
 */
export abstract class Component {
  /** Unique component type identifier */
  static readonly COMPONENT_ID: ComponentId = 0;
  
  /** Entity this component belongs to */
  entity: Entity = 0;
  
  /** Flag indicating if component is active */
  active: boolean = true;
  
  /** Reset component state for pooling */
  reset(): void {
    this.entity = 0;
    this.active = true;
  }
}

/**
 * Component pool for memory efficiency
 */
export interface ComponentPool<T extends Component> {
  acquire(): T;
  release(component: T): void;
  size(): number;
  available(): number;
}

/**
 * Archetype - defines a set of components that entities can have
 * Used for efficient query caching
 */
export type Archetype = ReadonlyArray<ComponentId>;

/**
 * Query definition for finding entities
 */
export interface QueryDef {
  /** Components that must be present */
  all?: ComponentId[];
  /** Components that must NOT be present */
  none?: ComponentId[];
  /** Components where at least one must be present */
  any?: ComponentId[];
}

/**
 * System execution priority
 */
export enum SystemPriority {
  PRE_UPDATE = 0,
  INPUT = 100,
  PHYSICS = 200,
  COLLISION = 300,
  UPDATE = 400,
  ANIMATION = 500,
  RENDER_PREP = 600,
  RENDER = 700,
  POST_UPDATE = 800,
  CLEANUP = 900
}

/**
 * System base class
 * Systems contain logic that operates on entities with specific components
 */
export abstract class System {
  /** System name for debugging */
  abstract readonly name: string;
  
  /** Execution priority (lower = earlier) */
  readonly priority: number = SystemPriority.UPDATE;
  
  /** Components this system queries for */
  abstract readonly query: QueryDef;
  
  /** Whether this system is currently active */
  enabled: boolean = true;
  
  /** Reference to the world */
  protected world!: World;
  
  /** Cached query results */
  protected entities: Entity[] = [];
  
  /** Initialize system with world reference */
  init(world: World): void {
    this.world = world;
  }
  
  /** Called once when system is added to world */
  onInit(): void {}
  
  /** Called once when system is removed from world */
  onDestroy(): void {}
  
  /** Called when an entity starts matching the query */
  onEntityAdded(entity: Entity): void {
    this.entities.push(entity);
  }
  
  /** Called when an entity stops matching the query */
  onEntityRemoved(entity: Entity): void {
    const index = this.entities.indexOf(entity);
    if (index !== -1) {
      this.entities.splice(index, 1);
    }
  }
  
  /** Main update loop */
  abstract update(deltaTime: number): void;
}

/**
 * Event types for ECS
 */
export enum ECSEventType {
  ENTITY_CREATED = 'entity_created',
  ENTITY_DESTROYED = 'entity_destroyed',
  COMPONENT_ADDED = 'component_added',
  COMPONENT_REMOVED = 'component_removed',
  QUERY_MATCH = 'query_match',
  QUERY_UNMATCH = 'query_unmatch'
}

/**
 * ECS Event interface
 */
export interface ECSEvent<T = unknown> {
  type: ECSEventType;
  entity: Entity;
  data?: T;
  timestamp: number;
}

/**
 * World interface - main ECS container
 */
export interface World {
  /** Create a new entity */
  createEntity(): Entity;
  
  /** Destroy an entity and all its components */
  destroyEntity(entity: Entity): void;
  
  /** Check if entity exists */
  hasEntity(entity: Entity): boolean;
  
  /** Add component to entity */
  addComponent<T extends Component>(entity: Entity, component: T): T;
  
  /** Remove component from entity */
  removeComponent<T extends Component>(entity: Entity, componentClass: ComponentConstructor<T>): T | undefined;
  
  /** Get component from entity */
  getComponent<T extends Component>(entity: Entity, componentClass: ComponentConstructor<T>): T | undefined;
  
  /** Check if entity has component */
  hasComponent(entity: Entity, componentId: ComponentId): boolean;
  
  /** Get all components for entity */
  getComponents(entity: Entity): Component[];
  
  /** Add system to world */
  addSystem(system: System): void;
  
  /** Remove system from world */
  removeSystem(systemClass: new () => System): void;
  
  /** Get system by type */
  getSystem<T extends System>(systemClass: new () => T): T | undefined;
  
  /** Query entities */
  query(queryDef: QueryDef): Entity[];
  
  /** Update all systems */
  update(deltaTime: number): void;
  
  /** Subscribe to ECS events */
  subscribe(eventType: ECSEventType, callback: (event: ECSEvent) => void): void;
  
  /** Unsubscribe from ECS events */
  unsubscribe(eventType: ECSEventType, callback: (event: ECSEvent) => void): void;
  
  /** Get entity count */
  readonly entityCount: number;
  
  /** Get component registry */
  readonly componentRegistry: ComponentRegistry;
}

/**
 * Component registry for managing component types
 */
export interface ComponentRegistry {
  /** Register a new component type */
  register<T extends Component>(componentClass: ComponentConstructor<T>): ComponentId;
  
  /** Get component ID for a type */
  getId<T extends Component>(componentClass: ComponentConstructor<T>): ComponentId;
  
  /** Get component name by ID */
  getName(componentId: ComponentId): string;
  
  /** Get total registered component count */
  readonly count: number;
}

/**
 * Type alias for component storage
 */
export type ComponentStore = Map<ComponentId, Component>;

/**
 * Sparse set for efficient entity storage
 */
export interface SparseSet<T> {
  sparse: Map<number, number>;
  dense: T[];
  add(value: number, item: T): void;
  remove(value: number): T | undefined;
  has(value: number): boolean;
  get(value: number): T | undefined;
  clear(): void;
  readonly size: number;
}
