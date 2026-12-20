import {
  ocrNeedsNumberReview,
  ocrPolicy,
  transformBox,
  transformPoint,
  tableColumnSpan,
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
      {result.layout?.map((block, index) => {
        const [left, top, right, bottom] = block.area;
        const x = left * result.width,
          y = top * result.height;
        const font = Math.max(16, result.width * 0.019),
          badge = font * 1.45;
        const labelX = Math.max(0, Math.min(x, result.width - badge)),
          labelY = Math.max(0, y - badge);
        return (
          <g
            key={block.id}
            className="ocr-layout-region"
            data-ocr-layout-kind={block.kind}
            data-ocr-layout-language={block.language}
            data-ocr-layout-id={block.id}
            data-ocr-layout-excluded={block.excluded ? 'true' : undefined}
          >
            <rect
              x={x}
              y={y}
              width={(right - left) * result.width}
              height={(bottom - top) * result.height}
              vectorEffect="non-scaling-stroke"
            />
            <rect
              className="ocr-layout-label"
              x={labelX}
              y={labelY}
              width={badge}
              height={badge}
              rx={font * 0.15}
            />
            <text
              x={labelX + badge / 2}
              y={labelY + font * 1.08}
              textAnchor="middle"
              fontSize={font}
            >
              {index + 1}
            </text>
            {block.grid?.rows.slice(1, -1).map((row) => (
              <line
                key={row}
                x1={x}
                x2={right * result.width}
                y1={row * result.height}
                y2={row * result.height}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {block.grid?.columns
              .slice(1, -1)
              .flatMap((column, index) =>
                block
                  .grid!.rows.slice(0, -1)
                  .map((row, r) =>
                    tableColumnSpan(block.grid!, r, index + 1) > 0 ? (
                      <line
                        key={`${index}:${r}`}
                        x1={column * result.width}
                        x2={column * result.width}
                        y1={row * result.height}
                        y2={block.grid!.rows[r + 1]! * result.height}
                        vectorEffect="non-scaling-stroke"
                      />
                    ) : null,
                  ),
              )}
          </g>
        );
      })}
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
