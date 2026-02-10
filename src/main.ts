/**
 * VoxelEngine Next-Gen - Main Entry Point
 */

import { WebGLRenderer } from './renderer/WebGLRenderer';
import { ECSWorld } from './core/ecs/World';
import { EventBus, globalEventBus } from './core/events/EventBus';
import { Vector3 } from './core/math/Vector3';
import { Matrix4 } from './core/math/Matrix4';
import { Chunk, ChunkMesher, CHUNK_SIZE } from './world/Chunk';
import { TerrainGenerator } from './world/TerrainGenerator';
import { PlayerController, PlayerInputManager } from './player/PlayerController';
import { PBR_VERTEX_SHADER, PBR_FRAGMENT_SHADER } from './renderer/shaders/pbr';

class VoxelGame {
  private renderer: WebGLRenderer;
  private world: ECSWorld;
  private eventBus: EventBus;
  private player: PlayerController;
  private inputManager: PlayerInputManager;
  private terrainGen: TerrainGenerator;
  
  private chunks: Map<string, Chunk> = new Map();
  private chunkVAOs: Map<string, WebGLVertexArrayObject> = new Map();
  private chunkVBOs: Map<string, { position: WebGLBuffer; normal: WebGLBuffer; uv: WebGLBuffer; index: WebGLBuffer }> = new Map();
  
  private pbrProgram: WebGLProgram | null = null;
  
  private lastTime: number = 0;
  private running: boolean = false;
  
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.world = new ECSWorld();
    this.eventBus = globalEventBus;
    
    this.terrainGen = new TerrainGenerator({ seed: Date.now() });
    
    this.player = new PlayerController({}, new Vector3(0, 80, 0));
    this.inputManager = new PlayerInputManager(this.player);
    
    this.init();
  }
  
  private init(): void {
    const gl = this.renderer.context;
    
    // Create shader program
    this.pbrProgram = this.renderer.createProgram(PBR_VERTEX_SHADER, PBR_FRAGMENT_SHADER);
    
    // Generate initial chunks
    this.generateInitialChunks();
    
    // Attach input
    this.inputManager.attach(this.renderer.domElement);
    
    // Set clear color (sky blue)
    this.renderer.setClearColor(0.53, 0.81, 0.92, 1.0);
  }
  
  private generateInitialChunks(): void {
    const viewDistance = 4;
    
    for (let x = -viewDistance; x <= viewDistance; x++) {
      for (let z = -viewDistance; z <= viewDistance; z++) {
        this.generateChunk(x, z);
      }
    }
  }
  
  private generateChunk(x: number, z: number): void {
    const key = `${x},${z}`;
    if (this.chunks.has(key)) return;
    
    const chunk = new Chunk(x, z);
    this.terrainGen.generateChunk(chunk);
    this.chunks.set(key, chunk);
    
    this.uploadChunkMesh(chunk);
  }
  
  private uploadChunkMesh(chunk: Chunk): void {
    const gl = this.renderer.context;
    const key = `${chunk.x},${chunk.z}`;
    
    // Generate mesh
    const getNeighbor = (x: number, z: number) => this.chunks.get(`${x},${z}`) || null;
    const getTexture = (blockId: number) => [blockId % 16, Math.floor(blockId / 16)] as [number, number];
    
    const mesh = ChunkMesher.generateMesh(chunk, getNeighbor, getTexture);
    
    if (mesh.vertexCount === 0) return;
    
    // Create VAO
    const vao = this.renderer.createVAO();
    this.renderer.bindVAO(vao);
    
    // Create buffers
    const positionBuffer = this.renderer.createBuffer(gl.ARRAY_BUFFER, mesh.positions);
    const normalBuffer = this.renderer.createBuffer(gl.ARRAY_BUFFER, mesh.normals);
    const uvBuffer = this.renderer.createBuffer(gl.ARRAY_BUFFER, mesh.uvs);
    const indexBuffer = this.renderer.createBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
    
    // Set up attributes
    gl.enableVertexAttribArray(0);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    
    gl.enableVertexAttribArray(1);
    gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    
    gl.enableVertexAttribArray(2);
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    
    this.renderer.bindVAO(null);
    
    this.chunkVAOs.set(key, vao);
    this.chunkVBOs.set(key, { position: positionBuffer, normal: normalBuffer, uv: uvBuffer, index: indexBuffer });
    
    chunk.setMesh(mesh);
  }
  
  start(): void {
    this.running = true;
    this.lastTime = performance.now();
    this.gameLoop();
  }
  
  stop(): void {
    this.running = false;
  }
  
  private gameLoop = (): void => {
    if (!this.running) return;
    
    const now = performance.now();
    const deltaTime = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    
    this.update(deltaTime);
    this.render();
    
    requestAnimationFrame(this.gameLoop);
  };
  
  private update(deltaTime: number): void {
    // Update player
    const blockAccessor = {
      getBlock: (x: number, y: number, z: number) => this.getBlock(x, y, z),
      setBlock: (x: number, y: number, z: number, id: number) => this.setBlock(x, y, z, id),
      isSolid: (x: number, y: number, z: number) => this.isBlockSolid(x, y, z)
    };
    
    this.player.update(deltaTime, blockAccessor);
    this.player.resetMouseDeltas();
    
    // Update ECS world
    this.world.update(deltaTime);
  }
  
  private render(): void {
    this.renderer.beginFrame();
    
    const gl = this.renderer.context;
    
    if (this.pbrProgram) {
      this.renderer.useProgram(this.pbrProgram);
      
      // Set camera uniforms
      const viewMatrix = this.player.getViewMatrix();
      const projectionMatrix = Matrix4.perspective(
        70 * Math.PI / 180,
        this.renderer.domElement.width / this.renderer.domElement.height,
        0.1,
        1000
      );
      
      const eye = this.player.getEyePosition();
      
      this.renderer.setUniformMatrix4(this.pbrProgram, 'u_viewMatrix', viewMatrix);
      this.renderer.setUniformMatrix4(this.pbrProgram, 'u_projectionMatrix', projectionMatrix);
      this.renderer.setUniformVector3(this.pbrProgram, 'u_cameraPosition', eye);
      
      // Set lighting
      const sunDir = new Vector3(0.5, 1, 0.3).normalize();
      this.renderer.setUniformVector3(this.pbrProgram, 'u_sunDirection', sunDir);
      gl.uniform3f(gl.getUniformLocation(this.pbrProgram, 'u_sunColor'), 1, 0.95, 0.9);
      gl.uniform1f(gl.getUniformLocation(this.pbrProgram, 'u_sunIntensity'), 1.5);
      gl.uniform3f(gl.getUniformLocation(this.pbrProgram, 'u_ambientColor'), 0.3, 0.35, 0.4);
      
      // Render chunks
      for (const [key, vao] of this.chunkVAOs) {
        const chunk = this.chunks.get(key);
        if (!chunk) continue;
        
        const mesh = chunk.getMesh();
        if (!mesh) continue;
        
        // Set model matrix
        const modelMatrix = Matrix4.IDENTITY;
        this.renderer.setUniformMatrix4(this.pbrProgram, 'u_modelMatrix', modelMatrix);
        this.renderer.setUniformMatrix4(this.pbrProgram, 'u_normalMatrix', modelMatrix);
        
        // Set material
        gl.uniform3f(gl.getUniformLocation(this.pbrProgram, 'u_albedo'), 0.8, 0.8, 0.8);
        gl.uniform1f(gl.getUniformLocation(this.pbrProgram, 'u_metallic'), 0.0);
        gl.uniform1f(gl.getUniformLocation(this.pbrProgram, 'u_roughness'), 0.8);
        gl.uniform1f(gl.getUniformLocation(this.pbrProgram, 'u_ao'), 1.0);
        gl.uniform1i(gl.getUniformLocation(this.pbrProgram, 'u_useAlbedoMap'), 0);
        
        // Draw
        this.renderer.bindVAO(vao);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.chunkVBOs.get(key)!.index);
        this.renderer.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
      }
    }
    
    this.renderer.endFrame();
  }
  
  private getBlock(x: number, y: number, z: number): number {
    const chunkX = Math.floor(x / CHUNK_SIZE);
    const chunkZ = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(`${chunkX},${chunkZ}`);
    
    if (!chunk) return 0;
    
    const localX = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const localZ = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    
    return chunk.getBlock(localX, y, localZ);
  }
  
  private setBlock(x: number, y: number, z: number, blockId: number): void {
    const chunkX = Math.floor(x / CHUNK_SIZE);
    const chunkZ = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(`${chunkX},${chunkZ}`);
    
    if (!chunk) return;
    
    const localX = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const localZ = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    
    chunk.setBlock(localX, y, localZ, blockId);
    chunk.markMeshDirty();
    
    // Re-upload mesh
    this.uploadChunkMesh(chunk);
  }
  
  private isBlockSolid(x: number, y: number, z: number): boolean {
    const block = this.getBlock(x, y, z);
    return block > 0 && block !== 8 && block !== 9; // Not air or water
  }
}

// Initialize game
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  
  if (!canvas) {
    const newCanvas = document.createElement('canvas');
    newCanvas.id = 'game-canvas';
    newCanvas.style.width = '100%';
    newCanvas.style.height = '100vh';
    newCanvas.style.display = 'block';
    document.body.appendChild(newCanvas);
    
    const game = new VoxelGame(newCanvas);
    game.start();
  } else {
    const game = new VoxelGame(canvas);
    game.start();
  }
});

export { VoxelGame };
