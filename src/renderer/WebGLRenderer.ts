/**
 * WebGL2 Renderer - High-performance rendering engine
 * Supports PBR materials, shadows, SSAO, and post-processing
 */

import { Matrix4 } from '../core/math/Matrix4';
import { Vector3 } from '../core/math/Vector3';

/**
 * Renderer capabilities detected from WebGL context
 */
export interface RendererCapabilities {
  maxTextureSize: number;
  maxCubeMapSize: number;
  maxRenderbufferSize: number;
  maxVertexAttribs: number;
  maxVertexUniforms: number;
  maxFragmentUniforms: number;
  maxTextureUnits: number;
  maxAnisotropy: number;
  floatTextures: boolean;
  depthTextures: boolean;
  drawBuffers: boolean;
  shaderTextureLod: boolean;
  instancing: boolean;
}

/**
 * Renderer configuration options
 */
export interface RendererOptions {
  canvas?: HTMLCanvasElement;
  antialias?: boolean;
  alpha?: boolean;
  depth?: boolean;
  stencil?: boolean;
  premultipliedAlpha?: boolean;
  preserveDrawingBuffer?: boolean;
  powerPreference?: 'default' | 'high-performance' | 'low-power';
  pixelRatio?: number;
}

/**
 * Render statistics for profiling
 */
export interface RenderStats {
  frameCount: number;
  fps: number;
  drawCalls: number;
  triangles: number;
  vertices: number;
  textures: number;
  shaders: number;
  geometries: number;
  frameTime: number;
  cpuTime: number;
  gpuTime: number;
}

/**
 * Clear settings for render target
 */
export interface ClearSettings {
  color: boolean;
  depth: boolean;
  stencil: boolean;
}

/**
 * WebGL2 Renderer Implementation
 */
export class WebGLRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private capabilities: RendererCapabilities;
  private stats: RenderStats;
  private pixelRatio: number;
  
  private currentProgram: WebGLProgram | null = null;
  private currentVAO: WebGLVertexArrayObject | null = null;
  private currentFramebuffer: WebGLFramebuffer | null = null;
  
  private viewportX: number = 0;
  private viewportY: number = 0;
  private viewportWidth: number = 0;
  private viewportHeight: number = 0;
  
  private clearColor: [number, number, number, number] = [0, 0, 0, 1];
  private clearDepth: number = 1.0;
  private clearStencil: number = 0;
  
  private lastFrameTime: number = 0;
  private frameStartTime: number = 0;
  
  constructor(options: RendererOptions = {}) {
    // Get or create canvas
    this.canvas = options.canvas ?? document.createElement('canvas');
    
    // Get WebGL2 context
    const contextOptions: WebGLContextAttributes = {
      alpha: options.alpha ?? false,
      antialias: options.antialias ?? true,
      depth: options.depth ?? true,
      stencil: options.stencil ?? false,
      premultipliedAlpha: options.premultipliedAlpha ?? false,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
      powerPreference: options.powerPreference ?? 'high-performance'
    };
    
    const gl = this.canvas.getContext('webgl2', contextOptions);
    if (!gl) {
      throw new Error('WebGL2 is not supported');
    }
    this.gl = gl;
    
    // Set pixel ratio
    this.pixelRatio = options.pixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
    
    // Detect capabilities
    this.capabilities = this.detectCapabilities();
    
    // Initialize stats
    this.stats = {
      frameCount: 0,
      fps: 0,
      drawCalls: 0,
      triangles: 0,
      vertices: 0,
      textures: 0,
      shaders: 0,
      geometries: 0,
      frameTime: 0,
      cpuTime: 0,
      gpuTime: 0
    };
    
    // Initialize WebGL state
    this.initState();
  }
  
  /**
   * Get WebGL context
   */
  get context(): WebGL2RenderingContext {
    return this.gl;
  }
  
  /**
   * Get canvas element
   */
  get domElement(): HTMLCanvasElement {
    return this.canvas;
  }
  
  /**
   * Get renderer capabilities
   */
  get info(): RendererCapabilities {
    return this.capabilities;
  }
  
  /**
   * Get render statistics
   */
  get statistics(): RenderStats {
    return this.stats;
  }
  
  /**
   * Get viewport size
   */
  get size(): { width: number; height: number } {
    return {
      width: this.viewportWidth,
      height: this.viewportHeight
    };
  }
  
  /**
   * Initialize WebGL state
   */
  private initState(): void {
    const gl = this.gl;
    
    // Enable extensions
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('WEBGL_compressed_texture_s3tc');
    gl.getExtension('WEBGL_compressed_texture_etc');
    
    // Set initial state
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    
    // Set viewport
    this.updateViewport();
  }
  
  /**
   * Detect renderer capabilities
   */
  private detectCapabilities(): RendererCapabilities {
    const gl = this.gl;
    
    const extAnisotropic = gl.getExtension('EXT_texture_filter_anisotropic');
    
    return {
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      maxCubeMapSize: gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE),
      maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      maxVertexAttribs: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
      maxVertexUniforms: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
      maxFragmentUniforms: gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS),
      maxTextureUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
      maxAnisotropy: extAnisotropic 
        ? gl.getParameter(extAnisotropic.MAX_TEXTURE_MAX_ANISOTROPY_EXT) 
        : 1,
      floatTextures: !!gl.getExtension('EXT_color_buffer_float'),
      depthTextures: true, // Always supported in WebGL2
      drawBuffers: true, // Always supported in WebGL2
      shaderTextureLod: true, // Always supported in WebGL2
      instancing: true // Always supported in WebGL2
    };
  }
  
  /**
   * Resize renderer
   */
  resize(width: number, height: number): void {
    const scaledWidth = Math.floor(width * this.pixelRatio);
    const scaledHeight = Math.floor(height * this.pixelRatio);
    
    if (this.canvas.width !== scaledWidth || this.canvas.height !== scaledHeight) {
      this.canvas.width = scaledWidth;
      this.canvas.height = scaledHeight;
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      this.updateViewport();
    }
  }
  
  /**
   * Update viewport
   */
  private updateViewport(): void {
    this.viewportWidth = this.canvas.width;
    this.viewportHeight = this.canvas.height;
    this.gl.viewport(0, 0, this.viewportWidth, this.viewportHeight);
  }
  
  /**
   * Set clear color
   */
  setClearColor(r: number, g: number, b: number, a: number = 1): void {
    this.clearColor = [r, g, b, a];
    this.gl.clearColor(r, g, b, a);
  }
  
  /**
   * Clear framebuffer
   */
  clear(settings: ClearSettings = { color: true, depth: true, stencil: true }): void {
    let mask = 0;
    if (settings.color) mask |= this.gl.COLOR_BUFFER_BIT;
    if (settings.depth) mask |= this.gl.DEPTH_BUFFER_BIT;
    if (settings.stencil) mask |= this.gl.STENCIL_BUFFER_BIT;
    this.gl.clear(mask);
  }
  
  /**
   * Begin frame
   */
  beginFrame(): void {
    this.frameStartTime = performance.now();
    this.stats.drawCalls = 0;
    this.stats.triangles = 0;
    this.stats.vertices = 0;
    this.clear();
  }
  
  /**
   * End frame
   */
  endFrame(): void {
    const now = performance.now();
    this.stats.frameTime = now - this.frameStartTime;
    this.stats.cpuTime = this.stats.frameTime;
    this.stats.frameCount++;
    
    // Calculate FPS
    const delta = now - this.lastFrameTime;
    if (delta > 0) {
      this.stats.fps = Math.round(1000 / delta);
    }
    this.lastFrameTime = now;
  }
  
  /**
   * Create shader program
   */
  createProgram(vertexSource: string, fragmentSource: string): WebGLProgram {
    const gl = this.gl;
    
    const vertexShader = this.compileShader(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    
    const program = gl.createProgram();
    if (!program) {
      throw new Error('Failed to create shader program');
    }
    
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Shader program link failed: ${info}`);
    }
    
    // Clean up shaders
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    
    this.stats.shaders++;
    
    return program;
  }
  
  /**
   * Compile shader
   */
  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    
    if (!shader) {
      throw new Error('Failed to create shader');
    }
    
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      const typeName = type === gl.VERTEX_SHADER ? 'vertex' : 'fragment';
      gl.deleteShader(shader);
      throw new Error(`${typeName} shader compilation failed: ${info}`);
    }
    
    return shader;
  }
  
  /**
   * Use program
   */
  useProgram(program: WebGLProgram): void {
    if (this.currentProgram !== program) {
      this.gl.useProgram(program);
      this.currentProgram = program;
    }
  }
  
  /**
   * Create vertex array object
   */
  createVAO(): WebGLVertexArrayObject {
    const vao = this.gl.createVertexArray();
    if (!vao) {
      throw new Error('Failed to create VAO');
    }
    return vao;
  }
  
  /**
   * Bind vertex array object
   */
  bindVAO(vao: WebGLVertexArrayObject | null): void {
    if (this.currentVAO !== vao) {
      this.gl.bindVertexArray(vao);
      this.currentVAO = vao;
    }
  }
  
  /**
   * Create buffer
   */
  createBuffer(target: number, data: ArrayBuffer | ArrayBufferView, usage: number = this.gl.STATIC_DRAW): WebGLBuffer {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    
    if (!buffer) {
      throw new Error('Failed to create buffer');
    }
    
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, usage);
    
    return buffer;
  }
  
  /**
   * Create texture
   */
  createTexture(
    width: number,
    height: number,
    options: {
      format?: number;
      internalFormat?: number;
      type?: number;
      data?: ArrayBufferView | null;
      minFilter?: number;
      magFilter?: number;
      wrapS?: number;
      wrapT?: number;
      generateMipmaps?: boolean;
    } = {}
  ): WebGLTexture {
    const gl = this.gl;
    
    const texture = gl.createTexture();
    if (!texture) {
      throw new Error('Failed to create texture');
    }
    
    gl.bindTexture(gl.TEXTURE_2D, texture);
    
    const format = options.format ?? gl.RGBA;
    const internalFormat = options.internalFormat ?? gl.RGBA;
    const type = options.type ?? gl.UNSIGNED_BYTE;
    
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      internalFormat,
      width,
      height,
      0,
      format,
      type,
      options.data ?? null
    );
    
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, options.minFilter ?? gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, options.magFilter ?? gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, options.wrapS ?? gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, options.wrapT ?? gl.CLAMP_TO_EDGE);
    
    if (options.generateMipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    
    this.stats.textures++;
    
    return texture;
  }
  
  /**
   * Create framebuffer
   */
  createFramebuffer(): WebGLFramebuffer {
    const fb = this.gl.createFramebuffer();
    if (!fb) {
      throw new Error('Failed to create framebuffer');
    }
    return fb;
  }
  
  /**
   * Bind framebuffer
   */
  bindFramebuffer(framebuffer: WebGLFramebuffer | null): void {
    if (this.currentFramebuffer !== framebuffer) {
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, framebuffer);
      this.currentFramebuffer = framebuffer;
    }
  }
  
  /**
   * Draw arrays
   */
  drawArrays(mode: number, first: number, count: number): void {
    this.gl.drawArrays(mode, first, count);
    this.stats.drawCalls++;
    this.stats.vertices += count;
    
    if (mode === this.gl.TRIANGLES) {
      this.stats.triangles += count / 3;
    }
  }
  
  /**
   * Draw arrays instanced
   */
  drawArraysInstanced(mode: number, first: number, count: number, instanceCount: number): void {
    this.gl.drawArraysInstanced(mode, first, count, instanceCount);
    this.stats.drawCalls++;
    this.stats.vertices += count * instanceCount;
    
    if (mode === this.gl.TRIANGLES) {
      this.stats.triangles += (count / 3) * instanceCount;
    }
  }
  
  /**
   * Draw elements
   */
  drawElements(mode: number, count: number, type: number, offset: number): void {
    this.gl.drawElements(mode, count, type, offset);
    this.stats.drawCalls++;
    
    if (mode === this.gl.TRIANGLES) {
      this.stats.triangles += count / 3;
    }
  }
  
  /**
   * Draw elements instanced
   */
  drawElementsInstanced(
    mode: number,
    count: number,
    type: number,
    offset: number,
    instanceCount: number
  ): void {
    this.gl.drawElementsInstanced(mode, count, type, offset, instanceCount);
    this.stats.drawCalls++;
    
    if (mode === this.gl.TRIANGLES) {
      this.stats.triangles += (count / 3) * instanceCount;
    }
  }
  
  /**
   * Set uniform
   */
  setUniform(program: WebGLProgram, name: string, value: number | number[] | Float32Array): void {
    const gl = this.gl;
    const location = gl.getUniformLocation(program, name);
    
    if (!location) return;
    
    if (typeof value === 'number') {
      gl.uniform1f(location, value);
    } else if (value.length === 2) {
      gl.uniform2fv(location, value);
    } else if (value.length === 3) {
      gl.uniform3fv(location, value);
    } else if (value.length === 4) {
      gl.uniform4fv(location, value);
    } else if (value.length === 9) {
      gl.uniformMatrix3fv(location, false, value);
    } else if (value.length === 16) {
      gl.uniformMatrix4fv(location, false, value);
    }
  }
  
  /**
   * Set uniform matrix
   */
  setUniformMatrix4(program: WebGLProgram, name: string, matrix: Matrix4): void {
    const location = this.gl.getUniformLocation(program, name);
    if (location) {
      this.gl.uniformMatrix4fv(location, false, matrix.data);
    }
  }
  
  /**
   * Set uniform vector
   */
  setUniformVector3(program: WebGLProgram, name: string, vector: Vector3): void {
    const location = this.gl.getUniformLocation(program, name);
    if (location) {
      this.gl.uniform3fv(location, vector.data);
    }
  }
  
  /**
   * Enable depth test
   */
  setDepthTest(enabled: boolean): void {
    if (enabled) {
      this.gl.enable(this.gl.DEPTH_TEST);
    } else {
      this.gl.disable(this.gl.DEPTH_TEST);
    }
  }
  
  /**
   * Enable blending
   */
  setBlending(enabled: boolean): void {
    if (enabled) {
      this.gl.enable(this.gl.BLEND);
    } else {
      this.gl.disable(this.gl.BLEND);
    }
  }
  
  /**
   * Set blend mode
   */
  setBlendMode(srcFactor: number, dstFactor: number): void {
    this.gl.blendFunc(srcFactor, dstFactor);
  }
  
  /**
   * Enable culling
   */
  setCulling(enabled: boolean): void {
    if (enabled) {
      this.gl.enable(this.gl.CULL_FACE);
    } else {
      this.gl.disable(this.gl.CULL_FACE);
    }
  }
  
  /**
   * Set cull mode
   */
  setCullMode(mode: 'front' | 'back' | 'both'): void {
    switch (mode) {
      case 'front':
        this.gl.cullFace(this.gl.FRONT);
        break;
      case 'back':
        this.gl.cullFace(this.gl.BACK);
        break;
      case 'both':
        this.gl.cullFace(this.gl.FRONT_AND_BACK);
        break;
    }
  }
  
  /**
   * Dispose renderer
   */
  dispose(): void {
    // WebGL context will be lost when canvas is removed
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
