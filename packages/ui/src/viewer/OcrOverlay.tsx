import { ocrPolicy, transformBox } from '@pdf/pdf-core';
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
            className={
              line.confidence < ocrPolicy.lowConfidence
                ? 'ocr-region-low'
                : 'ocr-region'
            }
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}
