import {
  ocrNeedsNumberReview,
  ocrPolicy,
  transformBox,
  transformPoint,
} from '@pdf/pdf-core';
import type { OcrPageResult } from './ocr-raster';

export function OcrOverlay({
  result,
  image = false,
}: {
  result: OcrPageResult;
  image?: boolean;
}) {
  return (
    <svg
      className="ocr-overlay"
      data-ocr-overlay={image ? 'image' : 'pdf'}
      aria-hidden="true"
      viewBox={`0 0 ${result.width} ${result.height}`}
      preserveAspectRatio="none"
    >
      {result.lines.map((line, index) => {
        const className =
          line.confidence < ocrPolicy.lowConfidence
            ? 'ocr-region-low'
            : 'ocr-region';
        if (line.polygon) {
          const matrix = result.pdfToPixels;
          const points = matrix
            ? line.polygon.map((point) => transformPoint(matrix, point))
            : line.polygon;
          return (
            <polygon
              key={index}
              points={points.map((point) => point.join(',')).join(' ')}
              className={className}
              vectorEffect="non-scaling-stroke"
            />
          );
        }
        const [x, y, right, bottom] = result.pdfToPixels
          ? transformBox(result.pdfToPixels, line.box)
          : line.box;
        return (
          <rect
            key={index}
            x={x}
            y={y}
            width={right - x}
            height={bottom - y}
            className={className}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      {result.words.filter(ocrNeedsNumberReview).map((word, index) => {
        const [left, top, right, bottom] = word.box;
        const corners =
          word.polygon ??
          ([
            [left, top],
            [right, top],
            [right, bottom],
            [left, bottom],
          ] as const);
        const matrix = result.pdfToPixels;
        const points = matrix
          ? corners.map((point) => transformPoint(matrix, point))
          : corners;
        return (
          <path
            key={index}
            className="ocr-number-review"
            d={'M' + points.map((point) => point.join(',')).join('L') + 'Z'}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}
