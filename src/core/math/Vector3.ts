/**
 * Vector3 - High-performance 3D vector class
 * Optimized for game engine use with SIMD-like operations
 */

import { vec3, mat4, quat } from 'gl-matrix';

export class Vector3 {
  /** Internal gl-matrix vector storage */
  private _data: vec3;
  
  /** Pre-allocated temporary vectors for calculations */
  private static readonly _temp1: vec3 = vec3.create();
  private static readonly _temp2: vec3 = vec3.create();
  private static readonly _temp3: vec3 = vec3.create();
  
  /** Commonly used vectors (immutable) */
  static readonly ZERO = Object.freeze(new Vector3(0, 0, 0));
  static readonly ONE = Object.freeze(new Vector3(1, 1, 1));
  static readonly UP = Object.freeze(new Vector3(0, 1, 0));
  static readonly DOWN = Object.freeze(new Vector3(0, -1, 0));
  static readonly LEFT = Object.freeze(new Vector3(-1, 0, 0));
  static readonly RIGHT = Object.freeze(new Vector3(1, 0, 0));
  static readonly FORWARD = Object.freeze(new Vector3(0, 0, -1));
  static readonly BACK = Object.freeze(new Vector3(0, 0, 1));
  
  constructor(x: number = 0, y: number = 0, z: number = 0) {
    this._data = vec3.fromValues(x, y, z);
  }
  
  /** X component */
  get x(): number { return this._data[0]; }
  set x(value: number) { this._data[0] = value; }
  
  /** Y component */
  get y(): number { return this._data[1]; }
  set y(value: number) { this._data[1] = value; }
  
  /** Z component */
  get z(): number { return this._data[2]; }
  set z(value: number) { this._data[2] = value; }
  
  /** Get raw data array (for WebGL operations) */
  get data(): Float32Array { return this._data; }
  
  /** Vector length (magnitude) */
  get length(): number {
    return vec3.length(this._data);
  }
  
  /** Squared length (faster, no sqrt) */
  get lengthSquared(): number {
    return vec3.squaredLength(this._data);
  }
  
  /** Create a copy of this vector */
  clone(): Vector3 {
    return new Vector3(this.x, this.y, this.z);
  }
  
  /** Copy values from another vector */
  copy(other: Vector3): this {
    vec3.copy(this._data, other._data);
    return this;
  }
  
  /** Set vector components */
  set(x: number, y: number, z: number): this {
    this._data[0] = x;
    this._data[1] = y;
    this._data[2] = z;
    return this;
  }
  
  /** Set from array */
  setFromArray(array: ArrayLike<number>, offset: number = 0): this {
    this._data[0] = array[offset];
    this._data[1] = array[offset + 1];
    this._data[2] = array[offset + 2];
    return this;
  }
  
  /** Add another vector */
  add(other: Vector3): Vector3 {
    return new Vector3(
      this.x + other.x,
      this.y + other.y,
      this.z + other.z
    );
  }
  
  /** Add in place */
  addInPlace(other: Vector3): this {
    vec3.add(this._data, this._data, other._data);
    return this;
  }
  
  /** Subtract another vector */
  subtract(other: Vector3): Vector3 {
    return new Vector3(
      this.x - other.x,
      this.y - other.y,
      this.z - other.z
    );
  }
  
  /** Subtract in place */
  subtractInPlace(other: Vector3): this {
    vec3.subtract(this._data, this._data, other._data);
    return this;
  }
  
  /** Multiply by scalar */
  multiplyScalar(scalar: number): Vector3 {
    return new Vector3(
      this.x * scalar,
      this.y * scalar,
      this.z * scalar
    );
  }
  
  /** Multiply by scalar in place */
  multiplyScalarInPlace(scalar: number): this {
    vec3.scale(this._data, this._data, scalar);
    return this;
  }
  
  /** Component-wise multiply */
  multiply(other: Vector3): Vector3 {
    return new Vector3(
      this.x * other.x,
      this.y * other.y,
      this.z * other.z
    );
  }
  
  /** Component-wise multiply in place */
  multiplyInPlace(other: Vector3): this {
    vec3.multiply(this._data, this._data, other._data);
    return this;
  }
  
  /** Divide by scalar */
  divideScalar(scalar: number): Vector3 {
    return this.multiplyScalar(1 / scalar);
  }
  
  /** Dot product */
  dot(other: Vector3): number {
    return vec3.dot(this._data, other._data);
  }
  
  /** Cross product */
  cross(other: Vector3): Vector3 {
    const result = new Vector3();
    vec3.cross(result._data, this._data, other._data);
    return result;
  }
  
  /** Cross product in place */
  crossInPlace(other: Vector3): this {
    vec3.cross(this._data, this._data, other._data);
    return this;
  }
  
  /** Normalize to unit vector */
  normalize(): Vector3 {
    const result = new Vector3();
    vec3.normalize(result._data, this._data);
    return result;
  }
  
  /** Normalize in place */
  normalizeInPlace(): this {
    vec3.normalize(this._data, this._data);
    return this;
  }
  
  /** Negate vector */
  negate(): Vector3 {
    return new Vector3(-this.x, -this.y, -this.z);
  }
  
  /** Negate in place */
  negateInPlace(): this {
    vec3.negate(this._data, this._data);
    return this;
  }
  
  /** Distance to another vector */
  distanceTo(other: Vector3): number {
    return vec3.distance(this._data, other._data);
  }
  
  /** Squared distance (faster, no sqrt) */
  distanceToSquared(other: Vector3): number {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const dz = this.z - other.z;
    return dx * dx + dy * dy + dz * dz;
  }
  
  /** Manhattan distance */
  manhattanDistanceTo(other: Vector3): number {
    return Math.abs(this.x - other.x) + Math.abs(this.y - other.y) + Math.abs(this.z - other.z);
  }
  
  /** Linear interpolation to another vector */
  lerp(other: Vector3, t: number): Vector3 {
    const result = new Vector3();
    vec3.lerp(result._data, this._data, other._data, t);
    return result;
  }
  
  /** Lerp in place */
  lerpInPlace(other: Vector3, t: number): this {
    vec3.lerp(this._data, this._data, other._data, t);
    return this;
  }
  
  /** Reflect around a normal */
  reflect(normal: Vector3): Vector3 {
    const result = new Vector3();
    vec3.reflect(result._data, this._data, normal._data);
    return result;
  }
  
  /** Get angle to another vector (in radians) */
  angleTo(other: Vector3): number {
    const dot = this.dot(other);
    const len = this.length * other.length;
    if (len === 0) return 0;
    return Math.acos(Math.max(-1, Math.min(1, dot / len)));
  }
  
  /** Project onto another vector */
  projectOnVector(other: Vector3): Vector3 {
    const scalar = this.dot(other) / other.lengthSquared;
    return other.multiplyScalar(scalar);
  }
  
  /** Project onto a plane defined by normal */
  projectOnPlane(normal: Vector3): Vector3 {
    return this.subtract(normal.multiplyScalar(this.dot(normal)));
  }
  
  /** Rotate around axis by angle (radians) */
  rotateAround(axis: Vector3, angle: number): Vector3 {
    const q = quat.create();
    quat.setAxisAngle(q, axis._data, angle);
    
    const result = new Vector3();
    vec3.transformQuat(result._data, this._data, q);
    return result;
  }
  
  /** Transform by 4x4 matrix */
  transformMat4(matrix: mat4): Vector3 {
    const result = new Vector3();
    vec3.transformMat4(result._data, this._data, matrix);
    return result;
  }
  
  /** Transform by quaternion */
  transformQuat(quaternion: quat): Vector3 {
    const result = new Vector3();
    vec3.transformQuat(result._data, this._data, quaternion);
    return result;
  }
  
  /** Floor all components */
  floor(): Vector3 {
    return new Vector3(
      Math.floor(this.x),
      Math.floor(this.y),
      Math.floor(this.z)
    );
  }
  
  /** Ceil all components */
  ceil(): Vector3 {
    return new Vector3(
      Math.ceil(this.x),
      Math.ceil(this.y),
      Math.ceil(this.z)
    );
  }
  
  /** Round all components */
  round(): Vector3 {
    return new Vector3(
      Math.round(this.x),
      Math.round(this.y),
      Math.round(this.z)
    );
  }
  
  /** Get absolute values */
  abs(): Vector3 {
    return new Vector3(
      Math.abs(this.x),
      Math.abs(this.y),
      Math.abs(this.z)
    );
  }
  
  /** Get minimum component */
  min(): number {
    return Math.min(this.x, this.y, this.z);
  }
  
  /** Get maximum component */
  max(): number {
    return Math.max(this.x, this.y, this.z);
  }
  
  /** Clamp all components to range */
  clamp(min: number, max: number): Vector3 {
    return new Vector3(
      Math.max(min, Math.min(max, this.x)),
      Math.max(min, Math.min(max, this.y)),
      Math.max(min, Math.min(max, this.z))
    );
  }
  
  /** Component-wise minimum with another vector */
  minWith(other: Vector3): Vector3 {
    return new Vector3(
      Math.min(this.x, other.x),
      Math.min(this.y, other.y),
      Math.min(this.z, other.z)
    );
  }
  
  /** Component-wise maximum with another vector */
  maxWith(other: Vector3): Vector3 {
    return new Vector3(
      Math.max(this.x, other.x),
      Math.max(this.y, other.y),
      Math.max(this.z, other.z)
    );
  }
  
  /** Check if equals another vector */
  equals(other: Vector3, epsilon: number = 0.0001): boolean {
    return (
      Math.abs(this.x - other.x) < epsilon &&
      Math.abs(this.y - other.y) < epsilon &&
      Math.abs(this.z - other.z) < epsilon
    );
  }
  
  /** Check if all components are zero */
  isZero(): boolean {
    return this.x === 0 && this.y === 0 && this.z === 0;
  }
  
  /** Check if any component is NaN */
  isNaN(): boolean {
    return isNaN(this.x) || isNaN(this.y) || isNaN(this.z);
  }
  
  /** Check if finite */
  isFinite(): boolean {
    return isFinite(this.x) && isFinite(this.y) && isFinite(this.z);
  }
  
  /** Convert to string */
  toString(precision: number = 2): string {
    return `Vector3(${this.x.toFixed(precision)}, ${this.y.toFixed(precision)}, ${this.z.toFixed(precision)})`;
  }
  
  /** Convert to array */
  toArray(): [number, number, number] {
    return [this.x, this.y, this.z];
  }
  
  /** Create from array */
  static fromArray(array: ArrayLike<number>, offset: number = 0): Vector3 {
    return new Vector3(array[offset], array[offset + 1], array[offset + 2]);
  }
  
  /** Create from gl-matrix vec3 */
  static fromVec3(v: vec3): Vector3 {
    return new Vector3(v[0], v[1], v[2]);
  }
  
  /** Create random unit vector */
  static random(): Vector3 {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    return new Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi)
    );
  }
  
  /** Create random vector in cube */
  static randomInCube(scale: number = 1): Vector3 {
    return new Vector3(
      (Math.random() * 2 - 1) * scale,
      (Math.random() * 2 - 1) * scale,
      (Math.random() * 2 - 1) * scale
    );
  }
  
  /** Create random vector in sphere */
  static randomInSphere(radius: number = 1): Vector3 {
    const r = Math.pow(Math.random(), 1/3) * radius;
    return Vector3.random().multiplyScalar(r);
  }
  
  /** Lerp between two vectors */
  static lerp(a: Vector3, b: Vector3, t: number): Vector3 {
    return a.lerp(b, t);
  }
  
  /** Add two vectors */
  static add(a: Vector3, b: Vector3): Vector3 {
    return a.add(b);
  }
  
  /** Subtract two vectors */
  static subtract(a: Vector3, b: Vector3): Vector3 {
    return a.subtract(b);
  }
  
  /** Cross product of two vectors */
  static cross(a: Vector3, b: Vector3): Vector3 {
    return a.cross(b);
  }
  
  /** Dot product of two vectors */
  static dot(a: Vector3, b: Vector3): number {
    return a.dot(b);
  }
}
