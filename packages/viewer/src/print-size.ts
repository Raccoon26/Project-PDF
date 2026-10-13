export interface DisplayEnvironment {
  readonly width: number;
  readonly height: number;
  readonly ratio: number;
  readonly viewportScale: number;
}
export interface PrintCalibration {
  readonly version: 1;
  readonly pixelsPerMm: number;
  readonly environment: DisplayEnvironment;
}
export const estimatedPixelsPerMm = 96 / 25.4;
export function calibrationFromRuler(
  measuredMm: number,
  rulerCssPixels: number,
  environment: DisplayEnvironment,
): PrintCalibration | null {
  const pixelsPerMm = rulerCssPixels / measuredMm;
  if (
    !Number.isFinite(measuredMm) ||
    measuredMm < 10 ||
    measuredMm > 500 ||
    !Number.isFinite(pixelsPerMm) ||
    pixelsPerMm < 0.5 ||
    pixelsPerMm > 20
  )
    return null;
  return { version: 1, pixelsPerMm, environment };
}
export function parseCalibration(raw: string | null): PrintCalibration | null {
  try {
    const v: unknown = JSON.parse(raw ?? 'null');
    if (!v || typeof v !== 'object') return null;
    const c = v as PrintCalibration;
    if (
      c.version !== 1 ||
      !Number.isFinite(c.pixelsPerMm) ||
      c.pixelsPerMm < 0.5 ||
      c.pixelsPerMm > 20 ||
      !c.environment ||
      ![
        c.environment.width,
        c.environment.height,
        c.environment.ratio,
        c.environment.viewportScale,
      ].every((n) => Number.isFinite(n) && n > 0)
    )
      return null;
    return c;
  } catch {
    return null;
  }
}
export function displayChanged(
  a: DisplayEnvironment,
  b: DisplayEnvironment,
): boolean {
  return (
    a.width !== b.width ||
    a.height !== b.height ||
    Math.abs(a.ratio - b.ratio) > 0.01 ||
    Math.abs(a.viewportScale - b.viewportScale) > 0.01
  );
}
/** Metrics already include PDF UserUnit. This converts physical points to calibrated CSS pixels. */
export function printScale(pixelsPerMm: number): number {
  return (pixelsPerMm * 25.4) / 72;
}
