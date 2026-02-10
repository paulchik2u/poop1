/**
 * Quaternion - Rotation representation
 * Avoids gimbal lock and provides smooth interpolation
 */

import { quat, vec3, mat4 } from 'gl-matrix';
import { Vector3 } from './Vector3';

export class Quaternion {
  private _data: quat;
  
  /** Identity quaternion */
  static readonly IDENTITY = Object.freeze(new Quaternion());
  
  constructor(x: number = 0, y: number = 0, z: number = 0, w: number = 1) {
    this._data = quat.fromValues(x, y, z, w);
  }
  
  get x(): number { return this._data[0]; }
  set x(value: number) { this._data[0] = value; }
  
  get y(): number { return this._data[1]; }
  set y(value: number) { this._data[1] = value; }
  
  get z(): number { return this._data[2]; }
  set z(value: number) { this._data[2] = value; }
  
  get w(): number { return this._data[3]; }
  set w(value: number) { this._data[3] = value; }
  
  get data(): Float32Array { return this._data; }
  
  get length(): number {
    return quat.length(this._data);
  }
  
  get lengthSquared(): number {
    return quat.squaredLength(this._data);
  }
  
  clone(): Quaternion {
    return new Quaternion(this.x, this.y, this.z, this.w);
  }
  
  copy(other: Quaternion): this {
    quat.copy(this._data, other._data);
    return this;
  }
  
  set(x: number, y: number, z: number, w: number): this {
    this._data[0] = x;
    this._data[1] = y;
    this._data[2] = z;
    this._data[3] = w;
    return this;
  }
  
  identity(): this {
    quat.identity(this._data);
    return this;
  }
  
  normalize(): Quaternion {
    const result = new Quaternion();
    quat.normalize(result._data, this._data);
    return result;
  }
  
  normalizeInPlace(): this {
    quat.normalize(this._data, this._data);
    return this;
  }
  
  invert(): Quaternion {
    const result = new Quaternion();
    quat.invert(result._data, this._data);
    return result;
  }
  
  invertInPlace(): this {
    quat.invert(this._data, this._data);
    return this;
  }
  
  conjugate(): Quaternion {
    const result = new Quaternion();
    quat.conjugate(result._data, this._data);
    return result;
  }
  
  multiply(other: Quaternion): Quaternion {
    const result = new Quaternion();
    quat.multiply(result._data, this._data, other._data);
    return result;
  }
  
  multiplyInPlace(other: Quaternion): this {
    quat.multiply(this._data, this._data, other._data);
    return this;
  }
  
  rotateX(angle: number): Quaternion {
    const result = new Quaternion();
    quat.rotateX(result._data, this._data, angle);
    return result;
  }
  
  rotateY(angle: number): Quaternion {
    const result = new Quaternion();
    quat.rotateY(result._data, this._data, angle);
    return result;
  }
  
  rotateZ(angle: number): Quaternion {
    const result = new Quaternion();
    quat.rotateZ(result._data, this._data, angle);
    return result;
  }
  
  /** Calculate dot product */
  dot(other: Quaternion): number {
    return quat.dot(this._data, other._data);
  }
  
  /** Spherical linear interpolation */
  slerp(other: Quaternion, t: number): Quaternion {
    const result = new Quaternion();
    quat.slerp(result._data, this._data, other._data, t);
    return result;
  }
  
  /** Linear interpolation (faster but less accurate) */
  lerp(other: Quaternion, t: number): Quaternion {
    const result = new Quaternion();
    quat.lerp(result._data, this._data, other._data, t);
    return result;
  }
  
  /** Rotate a vector by this quaternion */
  rotateVector(v: Vector3): Vector3 {
    return v.transformQuat(this._data);
  }
  
  /** Get forward direction */
  get forward(): Vector3 {
    return this.rotateVector(Vector3.FORWARD);
  }
  
  /** Get up direction */
  get up(): Vector3 {
    return this.rotateVector(Vector3.UP);
  }
  
  /** Get right direction */
  get right(): Vector3 {
    return this.rotateVector(Vector3.RIGHT);
  }
  
  /** Convert to Euler angles (radians) */
  toEulerAngles(): Vector3 {
    const euler = vec3.create();
    quat.toEuler(euler, this._data);
    return new Vector3(euler[0], euler[1], euler[2]);
  }
  
  /** Convert to rotation matrix */
  toMatrix4(): mat4 {
    const m = mat4.create();
    mat4.fromQuat(m, this._data);
    return m;
  }
  
  /** Get angle of rotation (radians) */
  getAngle(): number {
    return 2 * Math.acos(Math.abs(this.w));
  }
  
  /** Get axis of rotation */
  getAxis(): Vector3 {
    const sinHalfAngle = Math.sqrt(1 - this.w * this.w);
    if (sinHalfAngle < 0.0001) {
      return Vector3.UP;
    }
    return new Vector3(
      this.x / sinHalfAngle,
      this.y / sinHalfAngle,
      this.z / sinHalfAngle
    ).normalize();
  }
  
  equals(other: Quaternion, epsilon: number = 0.0001): boolean {
    return (
      Math.abs(this.x - other.x) < epsilon &&
      Math.abs(this.y - other.y) < epsilon &&
      Math.abs(this.z - other.z) < epsilon &&
      Math.abs(this.w - other.w) < epsilon
    );
  }
  
  toString(): string {
    return `Quaternion(${this.x.toFixed(4)}, ${this.y.toFixed(4)}, ${this.z.toFixed(4)}, ${this.w.toFixed(4)})`;
  }
  
  // Static factory methods
  
  /** Create from Euler angles (radians) */
  static fromEulerAngles(x: number, y: number, z: number): Quaternion {
    const q = new Quaternion();
    quat.fromEuler(q._data, x * 180 / Math.PI, y * 180 / Math.PI, z * 180 / Math.PI);
    return q;
  }
  
  /** Create from Euler angles (Vector3) */
  static fromEulerVector(euler: Vector3): Quaternion {
    return Quaternion.fromEulerAngles(euler.x, euler.y, euler.z);
  }
  
  /** Create from axis-angle */
  static fromAxisAngle(axis: Vector3, angle: number): Quaternion {
    const q = new Quaternion();
    quat.setAxisAngle(q._data, axis.data, angle);
    return q;
  }
  
  /** Create from rotation matrix */
  static fromMatrix4(m: mat4): Quaternion {
    const q = new Quaternion();
    quat.fromMat3(q._data, m as any);
    return q;
  }
  
  /** Create looking in a direction */
  static lookAt(forward: Vector3, up: Vector3 = Vector3.UP): Quaternion {
    const z = forward.normalize().negate();
    const x = up.cross(z).normalize();
    const y = z.cross(x);
    
    const m = mat4.create();
    m[0] = x.x; m[1] = x.y; m[2] = x.z;
    m[4] = y.x; m[5] = y.y; m[6] = y.z;
    m[8] = z.x; m[9] = z.y; m[10] = z.z;
    
    const q = new Quaternion();
    quat.fromMat3(q._data, m as any);
    return q;
  }
  
  /** Create rotation from one vector to another */
  static fromToRotation(from: Vector3, to: Vector3): Quaternion {
    const q = new Quaternion();
    const fromNorm = from.normalize();
    const toNorm = to.normalize();
    
    const dot = fromNorm.dot(toNorm);
    
    if (dot >= 1 - 0.0001) {
      return Quaternion.IDENTITY.clone();
    }
    
    if (dot <= -1 + 0.0001) {
      // Vectors are opposite
      const axis = fromNorm.cross(Vector3.UP);
      if (axis.lengthSquared < 0.0001) {
        return Quaternion.fromAxisAngle(Vector3.RIGHT, Math.PI);
      }
      return Quaternion.fromAxisAngle(axis.normalize(), Math.PI);
    }
    
    const axis = fromNorm.cross(toNorm);
    const s = Math.sqrt((1 + dot) * 2);
    const invS = 1 / s;
    
    return new Quaternion(
      axis.x * invS,
      axis.y * invS,
      axis.z * invS,
      s * 0.5
    ).normalize();
  }
  
  /** Create from gl-matrix quat */
  static fromQuat(q: quat): Quaternion {
    return new Quaternion(q[0], q[1], q[2], q[3]);
  }
  
  /** Create random rotation */
  static random(): Quaternion {
    const u1 = Math.random();
    const u2 = Math.random();
    const u3 = Math.random();
    
    return new Quaternion(
      Math.sqrt(1 - u1) * Math.sin(2 * Math.PI * u2),
      Math.sqrt(1 - u1) * Math.cos(2 * Math.PI * u2),
      Math.sqrt(u1) * Math.sin(2 * Math.PI * u3),
      Math.sqrt(u1) * Math.cos(2 * Math.PI * u3)
    );
  }
}
