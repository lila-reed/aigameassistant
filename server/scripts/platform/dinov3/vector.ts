/** 样本特征按小端 Float32 存入 SQLite。 */
export function encodeVector(values: ArrayLike<number>): Buffer {
  const length = values.length;
  if (!Number.isInteger(length) || length < 1 || length > 384) throw new RangeError('向量维度必须为 1 到 384。');
  const blob = Buffer.alloc(length * 4);
  let nonzero = false;
  for (let i = 0; i < length; i++) {
    const value = values[i];
    if (!Number.isFinite(value)) throw new TypeError('向量必须只包含有限数值。');
    const rounded = Math.fround(value);
    if (rounded !== 0) nonzero = true;
    if (!Number.isFinite(rounded)) throw new RangeError('向量数值超出 Float32 范围。');
    blob.writeFloatLE(rounded, i * 4);
  }
  if (!nonzero) throw new RangeError('向量不能全为零。');
  return blob;
}

/** SQLite 可能返回未对齐的视图，不能直接转成 Float32Array。 */
export function decodeVector(blob: Uint8Array): Float32Array {
  if (blob.byteLength < 4 || blob.byteLength % 4 !== 0 || blob.byteLength > 384 * 4) {
    throw new RangeError('向量二进制长度错误。');
  }
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const result = new Float32Array(blob.byteLength / 4);
  let nonzero = false;
  for (let i = 0; i < result.length; i++) {
    const value = view.getFloat32(i * 4, true);
    if (!Number.isFinite(value)) throw new TypeError('向量必须只包含有限数值。');
    if (value !== 0) nonzero = true;
    result[i] = value;
  }
  if (!nonzero) throw new RangeError('向量不能全为零。');
  return result;
}

/** 先按最大值缩放，避免大数平方溢出。 */
export function unitVector(values: ArrayLike<number>): Float64Array {
  const length = values.length;
  if (!Number.isInteger(length) || length < 1 || length > 384) throw new RangeError('向量维度必须为 1 到 384。');
  const result = new Float64Array(length);
  let scale = 0;
  for (let i = 0; i < length; i++) {
    const value = values[i];
    if (!Number.isFinite(value)) throw new TypeError('向量必须只包含有限数值。');
    result[i] = value;
    scale = Math.max(scale, Math.abs(value));
  }
  if (scale === 0) throw new RangeError('向量不能全为零。');
  let sum = 0;
  for (const value of result) sum += (value / scale) ** 2;
  const norm = Math.sqrt(sum);
  for (let i = 0; i < length; i++) result[i] = (result[i] / scale) / norm;
  return result;
}
