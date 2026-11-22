import { useEffect, useRef, useCallback } from 'react';
import {
  validateGraphic,
  shapePaths,
  svgPath,
  orientationMatrices,
  multiplyMatrices,
  type AddedGraphic,
} from '@pdf/pdf-core';
const previews = new WeakMap<Blob, { url: string; references: number }>();
function retainPreview(blob: Blob): { url: string; release(): void } {
  let entry = previews.get(blob);
  if (!entry) {
    entry = { url: URL.createObjectURL(blob), references: 0 };
    previews.set(blob, entry);
  }
  entry.references++;
  const owned = entry;
  return {
    url: owned.url,
    release() {
      owned.references--;
      if (!owned.references) {
        URL.revokeObjectURL(owned.url);
        previews.delete(blob);
      }
    },
  };
}
export function GraphicPreview({ object }: { object: AddedGraphic }) {
  const blob =
    object.kind === 'image'
      ? (object.asset.preview ?? object.asset.blob)
      : null;
  const image = useRef<SVGImageElement>(null);
  const resource = useRef<{ blob: Blob; url: string } | null>(null);
  const bindImage = useCallback(
    (node: SVGImageElement | null) => {
      image.current = node;
      if (node && resource.current?.blob === blob)
        node.setAttribute('href', resource.current.url);
    },
    [blob],
  );
  useEffect(() => {
    if (!blob) return;
    const value = retainPreview(blob);
    resource.current = { blob, url: value.url };
    image.current?.setAttribute('href', value.url);
    return () => {
      resource.current = null;
      value.release();
    };
  }, [blob]);
  try {
    validateGraphic(object);
  } catch {
    return null;
  }
  if (object.kind === 'shape') {
    const paths = shapePaths(object);
    return (
      <svg
        width={object.width}
        height={object.height}
        aria-hidden="true"
        style={{ overflow: 'visible' }}
        opacity={object.opacity}
      >
        <path
          d={svgPath(paths.body)}
          stroke={object.stroke}
          fill={
            ['rectangle', 'ellipse'].includes(object.shape)
              ? (object.fill ?? 'none')
              : 'none'
          }
          strokeWidth={object.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d={svgPath(paths.heads)} fill={object.stroke} />
      </svg>
    );
  }
  const flip = [1, 0, 0, -1, 0, 1] as const;
  const transform = multiplyMatrices(
    [object.width, 0, 0, object.height, 0, 0],
    multiplyMatrices(
      flip,
      multiplyMatrices(
        orientationMatrices[object.asset.orientation - 1]!,
        flip,
      ),
    ),
  );
  return (
    <svg
      width={object.width}
      height={object.height}
      aria-hidden="true"
      opacity={object.opacity}
    >
      <image
        ref={bindImage}
        width="1"
        height="1"
        preserveAspectRatio="none"
        transform={`matrix(${transform.join(' ')})`}
      />
    </svg>
  );
}
