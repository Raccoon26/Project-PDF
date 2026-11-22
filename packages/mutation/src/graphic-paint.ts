import {
  multiplyMatrices,
  shapePaths,
  svgPath,
  throwIfCancelled,
  type AddedGraphic,
} from '@pdf/pdf-core';
import { orientationMatrices } from './image-pdf';
export async function paintGraphic(
  drawing: CanvasRenderingContext2D,
  object: AddedGraphic,
  signal: AbortSignal,
): Promise<void> {
  throwIfCancelled(signal);
  drawing.globalAlpha = object.opacity;
  if (object.kind === 'shape') {
    const paths = shapePaths(object);
    drawing.strokeStyle = object.stroke;
    drawing.fillStyle = object.fill ?? object.stroke;
    drawing.lineWidth = object.strokeWidth;
    drawing.lineJoin = drawing.lineCap = 'round';
    const body = new Path2D(svgPath(paths.body));
    if (object.fill && ['rectangle', 'ellipse'].includes(object.shape))
      drawing.fill(body);
    drawing.stroke(body);
    if (paths.heads.length) {
      drawing.fillStyle = object.stroke;
      drawing.fill(new Path2D(svgPath(paths.heads)));
    }
  } else {
    const image = await createImageBitmap(object.asset.blob);
    try {
      throwIfCancelled(signal);
      const flip = [1, 0, 0, -1, 0, 1] as const;
      drawing.scale(object.width, object.height);
      drawing.transform(
        ...multiplyMatrices(
          flip,
          multiplyMatrices(
            orientationMatrices[object.asset.orientation - 1]!,
            flip,
          ),
        ),
      );
      drawing.drawImage(image, 0, 0, 1, 1);
    } finally {
      image.close();
    }
  }
}
