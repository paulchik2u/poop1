/**
 * Event Bus - High-performance publish/subscribe event system
 * Supports synchronous and asynchronous event handling
 */

/**
 * Event priority levels
 */
export enum EventPriority {
  HIGHEST = 0,
  HIGH = 100,
  NORMAL = 200,
  LOW = 300,
  LOWEST = 400
}

/**
 * Base event interface
 */
export interface Event {
  /** Event type identifier */
  readonly type: string;
  /** Event timestamp */
  readonly timestamp: number;
  /** Whether this event has been cancelled */
  cancelled?: boolean;
  /** Event propagation stopped */
  propagationStopped?: boolean;
}

/**
 * Event handler function type
 */
export type EventHandler<T extends Event = Event> = (event: T) => void | Promise<void>;

/**
 * Event subscription options
 */
export interface EventSubscriptionOptions {
  /** Handler priority (lower = executed first) */
  priority?: number;
  /** Execute handler asynchronously */
  async?: boolean;
  /** Only execute once then unsubscribe */
  once?: boolean;
  /** Context to bind to handler */
  context?: unknown;
}

/**
 * Internal subscription record
 */
interface Subscription {
  id: number;
  handler: EventHandler;
  priority: number;
  async: boolean;
  once: boolean;
  context: unknown;
}

/**
 * Event Bus Implementation
 */
export class EventBus {
  private readonly subscriptions: Map<string, Subscription[]> = new Map();
  private readonly asyncQueue: Array<{ event: Event; handler: EventHandler }> = [];
  private nextSubscriptionId: number = 0;
  private isProcessingAsync: boolean = false;
  
  /**
   * Subscribe to an event type
   */
  on<T extends Event>(
    eventType: string,
    handler: EventHandler<T>,
    options: EventSubscriptionOptions = {}
  ): number {
    const subs = this.getOrCreateSubscriptions(eventType);
    
    const subscription: Subscription = {
      id: this.nextSubscriptionId++,
      handler: options.context ? handler.bind(options.context) : handler,
      priority: options.priority ?? EventPriority.NORMAL,
      async: options.async ?? false,
      once: options.once ?? false,
      context: options.context
    };
    
    // Insert sorted by priority
    let insertIndex = subs.length;
    for (let i = 0; i < subs.length; i++) {
      if (subscription.priority < subs[i].priority) {
        insertIndex = i;
        break;
      }
    }
    subs.splice(insertIndex, 0, subscription);
    
    return subscription.id;
  }
  
  /**
   * Subscribe to an event type (once)
   */
  once<T extends Event>(
    eventType: string,
    handler: EventHandler<T>,
    options: Omit<EventSubscriptionOptions, 'once'> = {}
  ): number {
    return this.on(eventType, handler, { ...options, once: true });
  }
  
  /**
   * Unsubscribe from an event type
   */
  off(subscriptionId: number): boolean {
    for (const [eventType, subs] of this.subscriptions) {
      const index = subs.findIndex(s => s.id === subscriptionId);
      if (index !== -1) {
        subs.splice(index, 1);
        if (subs.length === 0) {
          this.subscriptions.delete(eventType);
        }
        return true;
      }
    }
    return false;
  }
  
  /**
   * Unsubscribe all handlers for an event type
   */
  offAll(eventType: string): number {
    const subs = this.subscriptions.get(eventType);
    if (subs) {
      const count = subs.length;
      this.subscriptions.delete(eventType);
      return count;
    }
    return 0;
  }
  
  /**
   * Emit an event synchronously
   * Async handlers will be queued for later processing
   */
  emit<T extends Event>(event: T): T {
    const subs = this.subscriptions.get(event.type);
    if (!subs) return event;
    
    // Process synchronous handlers and queue async ones
    const toRemove: number[] = [];
    
    for (const sub of subs) {
      if (event.propagationStopped) break;
      
      if (sub.async) {
        this.asyncQueue.push({ event, handler: sub.handler });
      } else {
        try {
          sub.handler(event);
        } catch (error) {
          console.error(`Error in event handler for ${event.type}:`, error);
        }
      }
      
      if (sub.once) {
        toRemove.push(sub.id);
      }
    }
    
    // Remove once subscriptions
    for (const id of toRemove) {
      this.off(id);
    }
    
    return event;
  }
  
  /**
   * Emit an event and wait for all handlers (including async)
   */
  async emitAsync<T extends Event>(event: T): Promise<T> {
    this.emit(event);
    await this.processAsyncQueue();
    return event;
  }
  
  /**
   * Process all queued async handlers
   */
  async processAsyncQueue(): Promise<void> {
    if (this.isProcessingAsync) return;
    this.isProcessingAsync = true;
    
    while (this.asyncQueue.length > 0) {
      const { event, handler } = this.asyncQueue.shift()!;
      try {
        await handler(event);
      } catch (error) {
        console.error(`Error in async event handler:`, error);
      }
    }
    
    this.isProcessingAsync = false;
  }
  
  /**
   * Check if event type has subscribers
   */
  hasSubscribers(eventType: string): boolean {
    const subs = this.subscriptions.get(eventType);
    return subs !== undefined && subs.length > 0;
  }
  
  /**
   * Get subscriber count for event type
   */
  subscriberCount(eventType: string): number {
    return this.subscriptions.get(eventType)?.length ?? 0;
  }
  
  /**
   * Clear all subscriptions
   */
  clear(): void {
    this.subscriptions.clear();
    this.asyncQueue.length = 0;
  }
  
  /**
   * Get or create subscriptions array for event type
   */
  private getOrCreateSubscriptions(eventType: string): Subscription[] {
    let subs = this.subscriptions.get(eventType);
    if (!subs) {
      subs = [];
      this.subscriptions.set(eventType, subs);
    }
    return subs;
  }
}

/**
 * Global event bus instance
 */
export const globalEventBus = new EventBus();

/**
 * Event types used throughout the engine
 */
export enum EngineEventType {
  // Engine lifecycle
  ENGINE_INIT = 'engine:init',
  ENGINE_START = 'engine:start',
  ENGINE_STOP = 'engine:stop',
  ENGINE_RESIZE = 'engine:resize',
  
  // Rendering
  RENDER_BEGIN = 'render:begin',
  RENDER_END = 'render:end',
  RENDER_PASS_BEGIN = 'render:pass_begin',
  RENDER_PASS_END = 'render:pass_end',
  
  // World
  WORLD_LOAD = 'world:load',
  WORLD_UNLOAD = 'world:unload',
  CHUNK_LOAD = 'world:chunk_load',
  CHUNK_UNLOAD = 'world:chunk_unload',
  CHUNK_GENERATE = 'world:chunk_generate',
  BLOCK_CHANGE = 'world:block_change',
  
  // Player
  PLAYER_JOIN = 'player:join',
  PLAYER_LEAVE = 'player:leave',
  PLAYER_MOVE = 'player:move',
  PLAYER_INTERACT = 'player:interact',
  PLAYER_BREAK_BLOCK = 'player:break_block',
  PLAYER_PLACE_BLOCK = 'player:place_block',
  
  // Entity
  ENTITY_SPAWN = 'entity:spawn',
  ENTITY_DESPAWN = 'entity:despawn',
  ENTITY_DAMAGE = 'entity:damage',
  ENTITY_DEATH = 'entity:death',
  
  // Input
  INPUT_KEY_DOWN = 'input:key_down',
  INPUT_KEY_UP = 'input:key_up',
  INPUT_MOUSE_MOVE = 'input:mouse_move',
  INPUT_MOUSE_DOWN = 'input:mouse_down',
  INPUT_MOUSE_UP = 'input:mouse_up',
  INPUT_WHEEL = 'input:wheel',
  
  // UI
  UI_SHOW = 'ui:show',
  UI_HIDE = 'ui:hide',
  UI_CLICK = 'ui:click',
  
  // Asset
  ASSET_LOAD_START = 'asset:load_start',
  ASSET_LOAD_PROGRESS = 'asset:load_progress',
  ASSET_LOAD_COMPLETE = 'asset:load_complete',
  ASSET_LOAD_ERROR = 'asset:load_error'
}

/**
 * Engine Event base class
 */
export class EngineEvent implements Event {
  readonly timestamp: number;
  cancelled: boolean = false;
  propagationStopped: boolean = false;
  
  constructor(readonly type: string) {
    this.timestamp = performance.now();
  }
  
  cancel(): void {
    this.cancelled = true;
  }
  
  stopPropagation(): void {
    this.propagationStopped = true;
  }
}

/**
 * Block Change Event
 */
export class BlockChangeEvent extends EngineEvent {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly z: number,
    readonly oldBlockId: number,
    readonly newBlockId: number,
    readonly cause?: string
  ) {
    super(EngineEventType.BLOCK_CHANGE);
  }
}

/**
 * Chunk Load Event
 */
export class ChunkLoadEvent extends EngineEvent {
  constructor(
    readonly chunkX: number,
    readonly chunkZ: number,
    readonly fromDisk: boolean = false
  ) {
    super(EngineEventType.CHUNK_LOAD);
  }
}

/**
 * Player Move Event
 */
export class PlayerMoveEvent extends EngineEvent {
  constructor(
    readonly playerId: number,
    readonly oldX: number,
    readonly oldY: number,
    readonly oldZ: number,
    readonly newX: number,
    readonly newY: number,
    readonly newZ: number
  ) {
    super(EngineEventType.PLAYER_MOVE);
  }
}

/**
 * Input Key Event
 */
export class InputKeyEvent extends EngineEvent {
  constructor(
    readonly key: string,
    readonly code: string,
    readonly repeat: boolean,
    readonly shift: boolean,
    readonly ctrl: boolean,
    readonly alt: boolean
  ) {
    super(EngineEventType.INPUT_KEY_DOWN);
  }
}

/**
 * Input Mouse Event
 */
export class InputMouseEvent extends EngineEvent {
  constructor(
    readonly button: number,
    readonly x: number,
    readonly y: number,
    readonly deltaX: number = 0,
    readonly deltaY: number = 0
  ) {
    super(EngineEventType.INPUT_MOUSE_DOWN);
  }
}

/**
 * Asset Load Progress Event
 */
export class AssetLoadProgressEvent extends EngineEvent {
  constructor(
    readonly loaded: number,
    readonly total: number,
    readonly currentAsset?: string
  ) {
    super(EngineEventType.ASSET_LOAD_PROGRESS);
  }
}
