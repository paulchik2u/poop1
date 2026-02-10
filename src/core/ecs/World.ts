/**
 * ECS World Implementation
 * High-performance Entity Component System world
 */

import {
  Entity,
  ComponentId,
  Component,
  ComponentConstructor,
  ComponentRegistry,
  System,
  SystemPriority,
  QueryDef,
  World as IWorld,
  ECSEventType,
  ECSEvent,
  ComponentStore,
  SparseSet
} from './Component';

/**
 * Sparse Set implementation for efficient entity operations
 */
class SparseSetImpl<T> implements SparseSet<T> {
  sparse: Map<number, number> = new Map();
  dense: T[] = [];
  
  add(value: number, item: T): void {
    if (!this.sparse.has(value)) {
      this.sparse.set(value, this.dense.length);
      this.dense.push(item);
    }
  }
  
  remove(value: number): T | undefined {
    const index = this.sparse.get(value);
    if (index === undefined) return undefined;
    
    const item = this.dense[index];
    const last = this.dense.pop()!;
    
    if (index < this.dense.length) {
      this.dense[index] = last;
      // Update sparse index for moved element
      for (const [k, v] of this.sparse) {
        if (v === this.dense.length) {
          this.sparse.set(k, index);
          break;
        }
      }
    }
    
    this.sparse.delete(value);
    return item;
  }
  
  has(value: number): boolean {
    return this.sparse.has(value);
  }
  
  get(value: number): T | undefined {
    const index = this.sparse.get(value);
    return index !== undefined ? this.dense[index] : undefined;
  }
  
  clear(): void {
    this.sparse.clear();
    this.dense.length = 0;
  }
  
  get size(): number {
    return this.dense.length;
  }
}

/**
 * Component Registry Implementation
 */
class ComponentRegistryImpl implements ComponentRegistry {
  private nextId: ComponentId = 1;
  private readonly idMap: Map<ComponentConstructor, ComponentId> = new Map();
  private readonly nameMap: Map<ComponentId, string> = new Map();
  
  register<T extends Component>(componentClass: ComponentConstructor<T>): ComponentId {
    let id = this.idMap.get(componentClass);
    if (id !== undefined) return id;
    
    id = this.nextId++;
    this.idMap.set(componentClass, id);
    this.nameMap.set(id, componentClass.name);
    
    // Update static COMPONENT_ID
    (componentClass as any).COMPONENT_ID = id;
    
    return id;
  }
  
  getId<T extends Component>(componentClass: ComponentConstructor<T>): ComponentId {
    const id = this.idMap.get(componentClass);
    if (id === undefined) {
      throw new Error(`Component ${componentClass.name} not registered`);
    }
    return id;
  }
  
  getName(componentId: ComponentId): string {
    return this.nameMap.get(componentId) ?? `Unknown(${componentId})`;
  }
  
  get count(): number {
    return this.nextId - 1;
  }
}

/**
 * Query cache entry
 */
interface QueryCacheEntry {
  queryDef: QueryDef;
  entities: Set<Entity>;
  systems: Set<System>;
}

/**
 * ECS World Implementation
 */
export class ECSWorld implements IWorld {
  private readonly entities: Set<Entity> = new Set();
  private readonly entityComponents: Map<Entity, ComponentStore> = new Map();
  private readonly systems: System[] = [];
  private readonly systemMap: Map<new () => System, System> = new Map();
  private readonly queryCache: Map<string, QueryCacheEntry> = new Map();
  private readonly eventSubscribers: Map<ECSEventType, Set<(event: ECSEvent) => void>> = new Map();
  private readonly componentPools: Map<ComponentId, Component[]> = new Map();
  
  private nextEntityId: Entity = 1;
  private readonly recycledIds: Entity[] = [];
  
  readonly componentRegistry: ComponentRegistry = new ComponentRegistryImpl();
  
  /**
   * Create a new entity
   */
  createEntity(): Entity {
    let entity: Entity;
    
    if (this.recycledIds.length > 0) {
      entity = this.recycledIds.pop()!;
    } else {
      entity = this.nextEntityId++;
    }
    
    this.entities.add(entity);
    this.entityComponents.set(entity, new Map());
    
    this.emitEvent({
      type: ECSEventType.ENTITY_CREATED,
      entity,
      timestamp: performance.now()
    });
    
    return entity;
  }
  
  /**
   * Destroy an entity and all its components
   */
  destroyEntity(entity: Entity): void {
    if (!this.hasEntity(entity)) return;
    
    // Remove all components
    const store = this.entityComponents.get(entity);
    if (store) {
      for (const [componentId, component] of store) {
        this.releaseComponent(component);
        this.emitEvent({
          type: ECSEventType.COMPONENT_REMOVED,
          entity,
          data: { componentId },
          timestamp: performance.now()
        });
      }
      store.clear();
    }
    
    this.entityComponents.delete(entity);
    this.entities.delete(entity);
    this.recycledIds.push(entity);
    
    // Update query caches
    this.updateQueriesOnEntityRemoved(entity);
    
    this.emitEvent({
      type: ECSEventType.ENTITY_DESTROYED,
      entity,
      timestamp: performance.now()
    });
  }
  
  /**
   * Check if entity exists
   */
  hasEntity(entity: Entity): boolean {
    return this.entities.has(entity);
  }
  
  /**
   * Add component to entity
   */
  addComponent<T extends Component>(entity: Entity, component: T): T {
    if (!this.hasEntity(entity)) {
      throw new Error(`Entity ${entity} does not exist`);
    }
    
    const componentId = this.componentRegistry.getId(component.constructor as ComponentConstructor<T>);
    const store = this.entityComponents.get(entity)!;
    
    // Remove existing component if present
    if (store.has(componentId)) {
      this.removeComponent(entity, component.constructor as ComponentConstructor<T>);
    }
    
    component.entity = entity;
    store.set(componentId, component);
    
    // Update queries
    this.updateQueriesOnComponentChange(entity);
    
    this.emitEvent({
      type: ECSEventType.COMPONENT_ADDED,
      entity,
      data: { componentId, component },
      timestamp: performance.now()
    });
    
    return component;
  }
  
  /**
   * Remove component from entity
   */
  removeComponent<T extends Component>(entity: Entity, componentClass: ComponentConstructor<T>): T | undefined {
    if (!this.hasEntity(entity)) return undefined;
    
    const componentId = this.componentRegistry.getId(componentClass);
    const store = this.entityComponents.get(entity)!;
    const component = store.get(componentId) as T | undefined;
    
    if (component) {
      store.delete(componentId);
      this.releaseComponent(component);
      
      // Update queries
      this.updateQueriesOnComponentChange(entity);
      
      this.emitEvent({
        type: ECSEventType.COMPONENT_REMOVED,
        entity,
        data: { componentId },
        timestamp: performance.now()
      });
    }
    
    return component;
  }
  
  /**
   * Get component from entity
   */
  getComponent<T extends Component>(entity: Entity, componentClass: ComponentConstructor<T>): T | undefined {
    if (!this.hasEntity(entity)) return undefined;
    
    const componentId = this.componentRegistry.getId(componentClass);
    const store = this.entityComponents.get(entity)!;
    return store.get(componentId) as T | undefined;
  }
  
  /**
   * Check if entity has component
   */
  hasComponent(entity: Entity, componentId: ComponentId): boolean {
    const store = this.entityComponents.get(entity);
    return store?.has(componentId) ?? false;
  }
  
  /**
   * Get all components for entity
   */
  getComponents(entity: Entity): Component[] {
    const store = this.entityComponents.get(entity);
    return store ? Array.from(store.values()) : [];
  }
  
  /**
   * Add system to world
   */
  addSystem(system: System): void {
    if (this.systemMap.has(system.constructor as new () => System)) {
      console.warn(`System ${system.name} already exists in world`);
      return;
    }
    
    system.init(this);
    this.systems.push(system);
    this.systemMap.set(system.constructor as new () => System, system);
    
    // Sort systems by priority
    this.systems.sort((a, b) => a.priority - b.priority);
    
    // Register query for this system
    this.registerQuery(system.query, system);
    
    system.onInit();
  }
  
  /**
   * Remove system from world
   */
  removeSystem(systemClass: new () => System): void {
    const system = this.systemMap.get(systemClass);
    if (!system) return;
    
    system.onDestroy();
    
    const index = this.systems.indexOf(system);
    if (index !== -1) {
      this.systems.splice(index, 1);
    }
    
    this.systemMap.delete(systemClass);
    
    // Unregister query
    this.unregisterQuery(system.query, system);
  }
  
  /**
   * Get system by type
   */
  getSystem<T extends System>(systemClass: new () => T): T | undefined {
    return this.systemMap.get(systemClass) as T | undefined;
  }
  
  /**
   * Query entities
   */
  query(queryDef: QueryDef): Entity[] {
    const key = this.queryKey(queryDef);
    let entry = this.queryCache.get(key);
    
    if (!entry) {
      entry = {
        queryDef,
        entities: new Set(),
        systems: new Set()
      };
      this.queryCache.set(key, entry);
      
      // Populate initial results
      for (const entity of this.entities) {
        if (this.matchesQuery(entity, queryDef)) {
          entry.entities.add(entity);
        }
      }
    }
    
    return Array.from(entry.entities);
  }
  
  /**
   * Update all systems
   */
  update(deltaTime: number): void {
    for (const system of this.systems) {
      if (system.enabled) {
        system.update(deltaTime);
      }
    }
  }
  
  /**
   * Subscribe to ECS events
   */
  subscribe(eventType: ECSEventType, callback: (event: ECSEvent) => void): void {
    let subscribers = this.eventSubscribers.get(eventType);
    if (!subscribers) {
      subscribers = new Set();
      this.eventSubscribers.set(eventType, subscribers);
    }
    subscribers.add(callback);
  }
  
  /**
   * Unsubscribe from ECS events
   */
  unsubscribe(eventType: ECSEventType, callback: (event: ECSEvent) => void): void {
    this.eventSubscribers.get(eventType)?.delete(callback);
  }
  
  /**
   * Get entity count
   */
  get entityCount(): number {
    return this.entities.size;
  }
  
  /**
   * Generate query cache key
   */
  private queryKey(queryDef: QueryDef): string {
    const all = (queryDef.all ?? []).sort().join(',');
    const none = (queryDef.none ?? []).sort().join(',');
    const any = (queryDef.any ?? []).sort().join(',');
    return `all:${all}|none:${none}|any:${any}`;
  }
  
  /**
   * Check if entity matches query
   */
  private matchesQuery(entity: Entity, queryDef: QueryDef): boolean {
    const store = this.entityComponents.get(entity);
    if (!store) return false;
    
    const componentIds = new Set(store.keys());
    
    // Check 'all' - all must be present
    if (queryDef.all) {
      for (const id of queryDef.all) {
        if (!componentIds.has(id)) return false;
      }
    }
    
    // Check 'none' - none must be present
    if (queryDef.none) {
      for (const id of queryDef.none) {
        if (componentIds.has(id)) return false;
      }
    }
    
    // Check 'any' - at least one must be present
    if (queryDef.any && queryDef.any.length > 0) {
      let hasAny = false;
      for (const id of queryDef.any) {
        if (componentIds.has(id)) {
          hasAny = true;
          break;
        }
      }
      if (!hasAny) return false;
    }
    
    return true;
  }
  
  /**
   * Register query for a system
   */
  private registerQuery(queryDef: QueryDef, system: System): void {
    const key = this.queryKey(queryDef);
    let entry = this.queryCache.get(key);
    
    if (!entry) {
      entry = {
        queryDef,
        entities: new Set(),
        systems: new Set()
      };
      
      // Populate initial results
      for (const entity of this.entities) {
        if (this.matchesQuery(entity, queryDef)) {
          entry.entities.add(entity);
        }
      }
      
      this.queryCache.set(key, entry);
    }
    
    entry.systems.add(system);
    
    // Notify system of existing matching entities
    for (const entity of entry.entities) {
      system.onEntityAdded(entity);
    }
  }
  
  /**
   * Unregister query for a system
   */
  private unregisterQuery(queryDef: QueryDef, system: System): void {
    const key = this.queryKey(queryDef);
    const entry = this.queryCache.get(key);
    
    if (entry) {
      entry.systems.delete(system);
      
      // Notify system of removed entities
      for (const entity of entry.entities) {
        system.onEntityRemoved(entity);
      }
      
      // Clean up empty cache entries
      if (entry.systems.size === 0) {
        this.queryCache.delete(key);
      }
    }
  }
  
  /**
   * Update queries when component changes
   */
  private updateQueriesOnComponentChange(entity: Entity): void {
    for (const entry of this.queryCache.values()) {
      const matches = this.matchesQuery(entity, entry.queryDef);
      const inSet = entry.entities.has(entity);
      
      if (matches && !inSet) {
        entry.entities.add(entity);
        for (const system of entry.systems) {
          system.onEntityAdded(entity);
        }
        this.emitEvent({
          type: ECSEventType.QUERY_MATCH,
          entity,
          data: { queryDef: entry.queryDef },
          timestamp: performance.now()
        });
      } else if (!matches && inSet) {
        entry.entities.delete(entity);
        for (const system of entry.systems) {
          system.onEntityRemoved(entity);
        }
        this.emitEvent({
          type: ECSEventType.QUERY_UNMATCH,
          entity,
          data: { queryDef: entry.queryDef },
          timestamp: performance.now()
        });
      }
    }
  }
  
  /**
   * Update queries when entity is removed
   */
  private updateQueriesOnEntityRemoved(entity: Entity): void {
    for (const entry of this.queryCache.values()) {
      if (entry.entities.has(entity)) {
        entry.entities.delete(entity);
        for (const system of entry.systems) {
          system.onEntityRemoved(entity);
        }
      }
    }
  }
  
  /**
   * Emit ECS event
   */
  private emitEvent(event: ECSEvent): void {
    const subscribers = this.eventSubscribers.get(event.type);
    if (subscribers) {
      for (const callback of subscribers) {
        callback(event);
      }
    }
  }
  
  /**
   * Release component back to pool
   */
  private releaseComponent(component: Component): void {
    const componentId = this.componentRegistry.getId(component.constructor as ComponentConstructor);
    let pool = this.componentPools.get(componentId);
    if (!pool) {
      pool = [];
      this.componentPools.set(componentId, pool);
    }
    component.reset();
    pool.push(component);
  }
  
  /**
   * Acquire component from pool
   */
  acquireComponent<T extends Component>(componentClass: ComponentConstructor<T>): T {
    const componentId = this.componentRegistry.getId(componentClass);
    const pool = this.componentPools.get(componentId);
    
    if (pool && pool.length > 0) {
      return pool.pop() as T;
    }
    
    return new componentClass();
  }
  
  /**
   * Clear all entities and reset world
   */
  clear(): void {
    for (const entity of this.entities) {
      this.destroyEntity(entity);
    }
    this.queryCache.clear();
  }
}

// Re-export types
export * from './Component';
