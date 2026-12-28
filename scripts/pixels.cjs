// PNG buffers store straight RGBA. Composite the source over the destination.
function over(dst, to, src, from) {
  const alpha = src[from + 3];
  if (!alpha) return;
  const background = dst[to + 3];
  if (alpha === 255 || !background) {
    dst.writeUInt32LE(src.readUInt32LE(from), to);
    return;
  }
  const front = alpha * 255;
  const back = background * (255 - alpha);
  const total = front + back;
  for (let i = 0; i < 3; i++)
    dst[to + i] = Math.round((src[from + i] * front + dst[to + i] * back) / total);
  dst[to + 3] = Math.round(total / 255);
}

// Ground shadows form dark, translucent runs near the foot of the sprite.
function hasGroundShadow({ width, height, data }) {
  for (let y = Math.max(0, height - 8); y < height; y++) {
    let run = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3];
      if (alpha >= 16 && alpha < 224 && Math.max(data[i], data[i + 1], data[i + 2]) < 96) {
        if (++run >= 3) return true;
      } else run = 0;
    }
  }
  return false;
}

module.exports = { over, hasGroundShadow };
