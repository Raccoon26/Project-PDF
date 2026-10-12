import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  type PDFPage,
  type PDFObject,
} from 'pdf-lib';
import {
  GeometryError,
  geometryPolicy,
  normalizePageRotation,
  validateGeometry,
  type PageBox,
  type PdfPageGeometry,
} from '@pdf/pdf-core';
const key = PDFName.of;
/** ISO 32000 inheritance is limited to MediaBox/CropBox/Rotate here. UserUnit and other boxes are local. */
export function readPageGeometry(page: PDFPage): PdfPageGeometry {
  const context = page.doc.context;
  function inherited(name: string): PDFObject | undefined {
    const seen = new Set<PDFDict>();
    let node: PDFDict = page.node;
    for (let depth = 0; depth < geometryPolicy.maxParentDepth; depth++) {
      if (seen.has(node)) throw new GeometryError('invalid-box');
      seen.add(node);
      if (node.has(key(name))) return context.lookup(node.get(key(name)));
      const parent = node.get(key('Parent'));
      if (!parent) return undefined;
      const resolved = context.lookup(parent);
      if (!(resolved instanceof PDFDict))
        throw new GeometryError('invalid-box');
      node = resolved;
    }
    throw new GeometryError('geometry-limit');
  }
  function box(value: PDFObject | undefined, fallback?: PageBox): PageBox {
    if (value === undefined && fallback) return fallback;
    if (!(value instanceof PDFArray) || value.size() !== 4)
      throw new GeometryError('invalid-box');
    const coordinate = (i: number): number => {
      const n = context.lookup(value.get(i));
      if (!(n instanceof PDFNumber)) throw new GeometryError('invalid-box');
      return n.asNumber();
    };
    return [coordinate(0), coordinate(1), coordinate(2), coordinate(3)];
  }
  function number(value: PDFObject | undefined, fallback: number): number {
    if (value === undefined) return fallback;
    if (!(value instanceof PDFNumber)) throw new GeometryError('invalid-box');
    return value.asNumber();
  }
  const mediaBox = box(inherited('MediaBox'));
  const cropBox = box(inherited('CropBox'), mediaBox);
  return validateGeometry({
    mediaBox,
    cropBox,
    bleedBox: box(context.lookup(page.node.get(key('BleedBox'))), cropBox),
    trimBox: box(context.lookup(page.node.get(key('TrimBox'))), cropBox),
    artBox: box(context.lookup(page.node.get(key('ArtBox'))), cropBox),
    rotation: normalizePageRotation(number(inherited('Rotate'), 0)),
    userUnit: number(context.lookup(page.node.get(key('UserUnit'))), 1),
    explicitBoxes: (['bleedBox', 'trimBox', 'artBox'] as const).filter(
      (field) => page.node.has(key(field[0]!.toUpperCase() + field.slice(1))),
    ),
  });
}
