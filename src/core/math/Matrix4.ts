/**
 * Matrix4 - 4x4 transformation matrix
 * Column-major order for WebGL compatibility
 */

import { mat4, vec3, quat } from 'gl-matrix';
import { Vector3 } from './Vector3';

export class Matrix4 {
  private _data: mat4;
  
  /** Identity matrix (immutable) */
  static readonly IDENTITY = Object.freeze(new Matrix4());
  
  constructor(data?: mat4) {
    this._data = data ? mat4.clone(data) : mat4.create();
  }
  
  /** Get raw data array */
  get data(): Float32Array {
    return this._data;
  }
  
  /** Check if identity matrix */
  get isIdentity(): boolean {
    return mat4.equals(this._data, mat4.create());
  }
  
  /** Get determinant */
  get determinant(): number {
    return mat4.determinant(this._data);
  }
  
  /** Clone this matrix */
  clone(): Matrix4 {
    return new Matrix4(this._data);
  }
  
  /** Copy from another matrix */
  copy(other: Matrix4): this {
    mat4.copy(this._data, other._data);
    return this;
  }
  
  /** Set to identity */
  identity(): this {
    mat4.identity(this._data);
    return this;
  }
  
  /** Set from array (column-major) */
  setFromArray(array: ArrayLike<number>): this {
    mat4.set(
      this._data,
      array[0], array[1], array[2], array[3],
      array[4], array[5], array[6], array[7],
      array[8], array[9], array[10], array[11],
      array[12], array[13], array[14], array[15]
    );
    return this;
  }
  
  /** Multiply with another matrix */
  multiply(other: Matrix4): Matrix4 {
    const result = new Matrix4();
    mat4.multiply(result._data, this._data, other._data);
    return result;
  }
  
  /** Multiply in place */
  multiplyInPlace(other: Matrix4): this {
    mat4.multiply(this._data, this._data, other._data);
    return this;
  }
  
  /** Pre-multiply by another matrix */
  premultiply(other: Matrix4): Matrix4 {
    const result = new Matrix4();
    mat4.multiply(result._data, other._data, this._data);
    return result;
  }
  
  /** Multiply by scalar */
  multiplyScalar(scalar: number): Matrix4 {
    const result = this.clone();
    for (let i = 0; i < 16; i++) {
      result._data[i] *= scalar;
    }
    return result;
  }
  
  /** Get inverse matrix */
  invert(): Matrix4 {
    const result = new Matrix4();
    mat4.invert(result._data, this._data);
    return result;
  }
  
  /** Invert in place */
  invertInPlace(): this {
    mat4.invert(this._data, this._data);
    return this;
  }
  
  /** Get transpose */
  transpose(): Matrix4 {
    const result = new Matrix4();
    mat4.transpose(result._data, this._data);
    return result;
  }
  
  /** Transpose in place */
  transposeInPlace(): this {
    mat4.transpose(this._data, this._data);
    return this;
  }
  
  /** Translate by vector */
  translate(v: Vector3): Matrix4 {
    const result = this.clone();
    mat4.translate(result._data, result._data, v.data);
    return result;
  }
  
  /** Translate in place */
  translateInPlace(v: Vector3): this {
    mat4.translate(this._data, this._data, v.data);
    return this;
  }
  
  /** Scale by vector */
  scale(v: Vector3): Matrix4 {
    const result = this.clone();
    mat4.scale(result._data, result._data, v.data);
    return result;
  }
  
  /** Scale in place */
  scaleInPlace(v: Vector3): this {
    mat4.scale(this._data, this._data, v.data);
    return this;
  }
  
  /** Rotate around X axis */
  rotateX(angle: number): Matrix4 {
    const result = this.clone();
    mat4.rotateX(result._data, result._data, angle);
    return result;
  }
  
  /** Rotate around Y axis */
  rotateY(angle: number): Matrix4 {
    const result = this.clone();
    mat4.rotateY(result._data, result._data, angle);
    return result;
  }
  
  /** Rotate around Z axis */
  rotateZ(angle: number): Matrix4 {
    const result = this.clone();
    mat4.rotateZ(result._data, result._data, angle);
    return result;
  }
  
  /** Rotate around arbitrary axis */
  rotate(axis: Vector3, angle: number): Matrix4 {
    const result = this.clone();
    mat4.rotate(result._data, result._data, angle, axis.data);
    return result;
  }
  
  /** Rotate by quaternion */
  rotateQuat(q: quat): Matrix4 {
    const result = this.clone();
    mat4.fromQuat(result._data, q);
    mat4.multiply(result._data, this._data, result._data);
    return result;
  }
  
  /** Transform a point (includes translation) */
  transformPoint(v: Vector3): Vector3 {
    return v.transformMat4(this._data);
  }
  
  /** Transform a direction (ignores translation) */
  transformDirection(v: Vector3): Vector3 {
    const result = new Vector3();
    vec3.transformMat4(result.data, v.data, this._data);
    // Remove translation component
    const m = this._data;
    result.x = m[0] * v.x + m[4] * v.y + m[8] * v.z;
    result.y = m[1] * v.x + m[5] * v.y + m[9] * v.z;
    result.z = m[2] * v.x + m[6] * v.y + m[10] * v.z;
    return result.normalize();
  }
  
  /** Extract translation component */
  getTranslation(): Vector3 {
    return new Vector3(this._data[12], this._data[13], this._data[14]);
  }
  
  /** Extract scale component */
  getScale(): Vector3 {
    const m = this._data;
    return new Vector3(
      Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]),
      Math.sqrt(m[4] * m[4] + m[5] * m[5] + m[6] * m[6]),
      Math.sqrt(m[8] * m[8] + m[9] * m[9] + m[10] * m[10])
    );
  }
  
  /** Extract rotation as quaternion */
  getRotation(): quat {
    const q = quat.create();
    mat4.getRotation(q, this._data);
    return q;
  }
  
  /** Decompose into translation, rotation, scale */
  decompose(): { translation: Vector3; rotation: quat; scale: Vector3 } {
    return {
      translation: this.getTranslation(),
      rotation: this.getRotation(),
      scale: this.getScale()
    };
  }
  
  /** Set translation component */
  setTranslation(v: Vector3): this {
    this._data[12] = v.x;
    this._data[13] = v.y;
    this._data[14] = v.z;
    return this;
  }
  
  /** Look at target */
  lookAt(eye: Vector3, target: Vector3, up: Vector3 = Vector3.UP): Matrix4 {
    const result = new Matrix4();
    mat4.lookAt(result._data, eye.data, target.data, up.data);
    return result;
  }
  
  /** Create perspective projection matrix */
  static perspective(fovY: number, aspect: number, near: number, far: number): Matrix4 {
    const result = new Matrix4();
    mat4.perspective(result._data, fovY, aspect, near, far);
    return result;
  }
  
  /** Create orthographic projection matrix */
  static orthographic(
    left: number, right: number,
    bottom: number, top: number,
    near: number, far: number
  ): Matrix4 {
    const result = new Matrix4();
    mat4.ortho(result._data, left, right, bottom, top, near, far);
    return result;
  }
  
  /** Create from translation */
  static fromTranslation(v: Vector3): Matrix4 {
    const result = new Matrix4();
    mat4.fromTranslation(result._data, v.data);
    return result;
  }
  
  /** Create from scaling */
  static fromScaling(v: Vector3): Matrix4 {
    const result = new Matrix4();
    mat4.fromScaling(result._data, v.data);
    return result;
  }
  
  /** Create from rotation around X */
  static fromXRotation(angle: number): Matrix4 {
    const result = new Matrix4();
    mat4.fromXRotation(result._data, angle);
    return result;
  }
  
  /** Create from rotation around Y */
  static fromYRotation(angle: number): Matrix4 {
    const result = new Matrix4();
    mat4.fromYRotation(result._data, angle);
    return result;
  }
  
  /** Create from rotation around Z */
  static fromZRotation(angle: number): Matrix4 {
    const result = new Matrix4();
    mat4.fromZRotation(result._data, angle);
    return result;
  }
  
  /** Create from rotation around axis */
  static fromRotation(axis: Vector3, angle: number): Matrix4 {
    const result = new Matrix4();
    mat4.fromRotation(result._data, angle, axis.data);
    return result;
  }
  
  /** Create from quaternion */
  static fromQuat(q: quat): Matrix4 {
    const result = new Matrix4();
    mat4.fromQuat(result._data, q);
    return result;
  }
  
  /** Create TRS (Translation-Rotation-Scale) matrix */
  static compose(translation: Vector3, rotation: quat, scale: Vector3): Matrix4 {
    const result = new Matrix4();
    mat4.fromRotationTranslationScale(result._data, rotation, translation.data, scale.data);
    return result;
  }
  
  /** Check equality */
  equals(other: Matrix4, epsilon: number = 0.0001): boolean {
    for (let i = 0; i < 16; i++) {
      if (Math.abs(this._data[i] - other._data[i]) > epsilon) {
        return false;
      }
    }
    return true;
  }
  
  /** Convert to array */
  toArray(): number[] {
    return Array.from(this._data);
  }
  
  /** Convert to Float32Array */
  toFloat32Array(): Float32Array {
    return new Float32Array(this._data);
  }
  
  /** Create from array */
  static fromArray(array: ArrayLike<number>): Matrix4 {
    const result = new Matrix4();
    for (let i = 0; i < 16; i++) {
      result._data[i] = array[i];
    }
    return result;
  }
  
  /** Create from gl-matrix mat4 */
  static fromMat4(m: mat4): Matrix4 {
    return new Matrix4(m);
  }
  
  /** String representation */
  toString(): string {
    const m = this._data;
    return `Matrix4(\n  ${m[0].toFixed(4)}, ${m[4].toFixed(4)}, ${m[8].toFixed(4)}, ${m[12].toFixed(4)}\n  ${m[1].toFixed(4)}, ${m[5].toFixed(4)}, ${m[9].toFixed(4)}, ${m[13].toFixed(4)}\n  ${m[2].toFixed(4)}, ${m[6].toFixed(4)}, ${m[10].toFixed(4)}, ${m[14].toFixed(4)}\n  ${m[3].toFixed(4)}, ${m[7].toFixed(4)}, ${m[11].toFixed(4)}, ${m[15].toFixed(4)}\n)`;
  }
}
