import { inkCurves, type InkPoint } from '@pdf/pdf-core';

const xy = ([x, y]: InkPoint) => `${x} ${y}`;
export function inkStrokePath(stroke: readonly InkPoint[]) {
  const first = stroke[0];
  if (!first) return '';
  const curves = inkCurves(stroke);
  if (!curves.length)
    return `M ${xy(first)} L ${first[0] + 0.000001} ${first[1]}`;
  return `M ${xy(first)} ${curves.map((c) => `C ${xy(c.c1)} ${xy(c.c2)} ${xy(c.end)}`).join(' ')}`;
}

export function InkStrokes({
  strokes,
  color,
  width,
}: {
  strokes: readonly (readonly InkPoint[])[];
  color: string;
  width: number;
}) {
  return (
    <g fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
      {strokes.map((stroke, index) => {
        const pressured = stroke.some((point) => point[2] !== undefined);
        const curves = pressured ? inkCurves(stroke) : [];
        return curves.length ? (
          <g key={index}>
            {curves.map((c, i) => (
              <path
                key={i}
                d={`M ${xy(c.start)} C ${xy(c.c1)} ${xy(c.c2)} ${xy(c.end)}`}
                strokeWidth={width * (0.25 + c.pressure * 0.75)}
              />
            ))}
          </g>
        ) : (
          <path
            key={index}
            d={inkStrokePath(stroke)}
            strokeWidth={
              pressured
                ? width * (0.25 + (stroke[0]?.[2] ?? 0.5) * 0.75)
                : width
            }
          />
        );
      })}
    </g>
  );
}
