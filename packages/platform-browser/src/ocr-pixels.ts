import {
  defaultOcrAdjustments,
  type OcrAdjustments,
  type OcrRasterSample,
  type PageBox,
} from '@pdf/pdf-core';

export interface InkPlane {
  readonly values: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export function luminance(data: OcrRasterSample): InkPlane {
  const { width, height } = data;
  const values = new Uint8Array(width * height);
  for (let i = 0; i < values.length; i++) {
    const offset = 4 * i;
    values[i] =
      (54 * data.data[offset]! +
        183 * data.data[offset + 1]! +
        19 * data.data[offset + 2]!) >>
      8;
  }
  return { values, width, height };
}

function percentile(histogram: Uint32Array, count: number, percentile: number) {
  let total = 0;
  for (const [value, frequency] of histogram.entries()) {
    total += frequency;
    if (total > count * percentile) return value;
  }
  return 255;
}

export function inkProfile({ values }: InkPlane) {
  const histogram = new Uint32Array(256);
  for (const value of values) histogram[value]!++;
  const quantile = (q: number) => percentile(histogram, values.length, q);
  const middle = quantile(0.5);
  // Text can cover under four percent of a clean page. Use the tails so
  // sparse dark ink is not treated as faint text (or missed in a negative).
  const bright = quantile(0.995);
  const dark = quantile(0.01);
  const invert = middle < 112 && bright > 112 && bright - middle > 58;
  return { invert, middle, bright, dark };
}

export function autoAdjustments(
  plane: InkPlane,
  sourceWidth: number,
  sourceHeight: number,
): OcrAdjustments {
  const { invert, middle, bright, dark } = inkProfile(plane);
  const inkContrast = invert ? bright - middle : middle - dark;
  const uneven = !invert && middle > 110 && bright - middle > 16;
  const faint =
    !invert && middle > 110 && inkContrast >= 12 && inkContrast < 105;
  return {
    ...defaultOcrAdjustments,
    invert,
    flatten: uneven || faint,
    contrast: faint ? 22 : 0,
    upscale: Math.max(sourceWidth, sourceHeight) <= 460 && inkContrast > 12,
    deskew: Math.abs(inkContrast) > 30,
  };
}

function darkThreshold(plane: InkPlane, inverted: boolean) {
  const { middle, bright, dark } = inkProfile(plane);
  return inverted
    ? Math.min(213, 255 - Math.round((middle + bright) / 2))
    : Math.min(214, Math.round((middle + dark) / 2));
}

/** Compare bounded projection profiles along the requested writing axis. */
export function correctionAngle(
  plane: InkPlane,
  vertical: boolean,
  inverted: boolean,
) {
  const { width, height, values } = plane;
  const threshold = darkThreshold(plane, inverted);
  const coordinates: number[] = [];
  let xMin = width,
    xMax = 0,
    yMin = height,
    yMax = 0;
  for (let y = 3; y < height - 3; y++) {
    for (let x = 3; x < width - 3; x++) {
      const value = values[y * width + x]!;
      if ((inverted ? 255 - value : value) >= threshold) continue;
      coordinates.push(x, y);
      xMin = Math.min(xMin, x);
      xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y);
      yMax = Math.max(yMax, y);
    }
  }
  if (
    coordinates.length < 160 ||
    coordinates.length > width * height * 0.44 ||
    Math.min(xMax - xMin, yMax - yMin) < 24
  )
    return 0;
  const offset = Math.ceil(Math.hypot(width, height));
  const histogram = new Uint32Array(offset * 2 + 1);
  function score(degrees: number) {
    const angle = (degrees * Math.PI) / 180;
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    histogram.fill(0);
    for (let i = 0; i < coordinates.length; i += 2) {
      const x = coordinates[i]!,
        y = coordinates[i + 1]!;
      const bin = Math.round(vertical ? cos * x - sin * y : sin * x + cos * y);
      histogram[bin + offset]!++;
    }
    let sum = 0;
    for (const n of histogram) sum += n * n;
    return sum;
  }
  const original = score(0);
  let best = original,
    angle = 0;
  for (let trial = -6; trial <= 6; trial += 0.5) {
    if (trial === 0) continue;
    const measured = score(trial);
    if (measured > best) {
      best = measured;
      angle = trial;
    }
  }
  return Math.abs(angle) >= 1 && Math.abs(angle) < 6 && best > original * 1.11
    ? angle
    : 0;
}

/** Retain the box of all visible ink. Weak contrast or filled edges leave it alone. */
export function inkBounds(
  plane: InkPlane,
  invert: boolean,
): PageBox | undefined {
  const { values, width, height } = plane;
  const profile = inkProfile(plane);
  if (profile.bright - profile.dark < 45) return undefined;
  const cut = darkThreshold(plane, invert);
  let x0 = width,
    y0 = height,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = values[y * width + x]!;
      if ((invert ? 255 - value : value) >= cut) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + 1);
      y1 = Math.max(y1, y + 1);
    }
  }
  return x1 - x0 >= 16 && y1 - y0 >= 12 ? [x0, y0, x1, y1] : undefined;
}

/** Estimate white paper in tiles and interpolate between tile centers. */
function paperSurface(plane: InkPlane, invert: boolean) {
  const { values, width, height } = plane;
  const size = Math.max(24, Math.round(Math.max(width, height) / 24));
  const columns = Math.ceil(width / size),
    rows = Math.ceil(height / size);
  const estimates = new Uint8Array(columns * rows);
  const histogram = new Uint32Array(256);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let count = 0;
      histogram.fill(0);
      for (let y = row * size; y < Math.min(height, (row + 1) * size); y += 3) {
        for (
          let x = column * size;
          x < Math.min(width, (column + 1) * size);
          x += 3
        ) {
          const n = values[y * width + x]!;
          histogram[invert ? 255 - n : n]!++;
          count++;
        }
      }
      estimates[row * columns + column] = percentile(histogram, count, 0.82);
    }
  }
  return (x: number, y: number) => {
    const u = Math.min(columns - 1, Math.max(0, x / size - 0.5));
    const v = Math.min(rows - 1, Math.max(0, y / size - 0.5));
    const left = Math.floor(u),
      right = Math.min(columns - 1, left + 1);
    const top = Math.floor(v),
      bottom = Math.min(rows - 1, top + 1);
    const upper =
      estimates[top * columns + left]! * (1 - (u - left)) +
      estimates[top * columns + right]! * (u - left);
    const lower =
      estimates[bottom * columns + left]! * (1 - (u - left)) +
      estimates[bottom * columns + right]! * (u - left);
    return upper * (1 - (v - top)) + lower * (v - top);
  };
}

export function adjustPixels(image: ImageData, options: OcrAdjustments) {
  const {
    grayscale,
    brightness,
    contrast,
    denoise,
    sharpen,
    flatten,
    binary,
    invert,
  } = options;
  if (!(
    grayscale ||
    brightness ||
    contrast ||
    denoise ||
    sharpen ||
    flatten ||
    binary ||
    invert
  ))
    return;
  const plane = luminance(image);
  const paper = flatten || binary ? paperSurface(plane, invert) : undefined;
  const clamp = (value: number) => Math.min(255, Math.max(0, value));
  const tone = (value: number) =>
    clamp((value - 128) * (1 + contrast / 100) + 128 + 2.55 * brightness);
  const { values, width, height } = plane;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const original = values[i]!;
      let value = invert ? 255 - original : original;
      if (
        (denoise || sharpen) &&
        x > 0 &&
        x < width - 1 &&
        y > 0 &&
        y < height - 1
      ) {
        const a = values[i - 1]!,
          b = values[i + 1]!,
          c = values[i - width]!,
          d = values[i + width]!;
        const background = (a + b + c + d) * 0.25;
        const isolated =
          Math.max(a, b, c, d) - Math.min(a, b, c, d) < 18 &&
          Math.abs(original - background) > 38;
        if (denoise && isolated) value = invert ? 255 - background : background;
        else if (sharpen)
          value = clamp(
            value +
              0.55 * (invert ? background - original : original - background),
          );
      }
      const white = paper?.(x, y) ?? 255;
      if (flatten) value = clamp(value * (255 / Math.max(96, white)));
      const offset = i * 4;
      const mapped = binary
        ? tone(value) < tone((flatten ? 255 : white) - 15)
          ? 0
          : 255
        : tone(value);
      const gray = grayscale || binary || invert;
      for (let channel = 0; channel < 3; channel++) {
        image.data[offset + channel] = gray
          ? mapped
          : clamp(image.data[offset + channel]! + mapped - original);
      }
    }
  }
}
