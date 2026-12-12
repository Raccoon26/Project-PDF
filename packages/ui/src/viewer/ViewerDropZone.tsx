import {
  useContext,
  useEffect,
  useEffectEvent,
  type ComponentPropsWithRef,
} from 'react';
import type { JobContext } from '@pdf/core';
import type { PdfDocumentSource } from '@pdf/pdf-core';
import { EditingContext } from './text-editing-context';
import { useDecorations } from './decoration-context';

function isImage(name: string, mime = '') {
  return (
    mime.startsWith('image/') ||
    /\.(avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|tiff?|webp)$/i.test(name)
  );
}

export function ViewerDropZone({
  listenDrops,
  readDroppedImage,
  openSource,
  openFile,
  fail,
  ...section
}: ComponentPropsWithRef<'section'> & {
  listenDrops:
    | ((
        receive: (source: PdfDocumentSource) => void,
        fail: () => void,
      ) => Promise<() => void>)
    | undefined;
  readDroppedImage:
    | ((source: PdfDocumentSource, context: JobContext) => Promise<File>)
    | undefined;
  openSource(source: PdfDocumentSource): void;
  openFile: ((file: File) => void) | undefined;
  fail(): void;
}) {
  const editing = useContext(EditingContext);
  const decorations = useDecorations();
  const receive = useEffectEvent((source: PdfDocumentSource) => {
    if (!isImage(source.name)) {
      openSource(source);
      return;
    }
    if (decorations?.draft?.kind === 'image' && readDroppedImage)
      void decorations
        .importImage((context) => readDroppedImage(source, context))
        .finally(() => source.close())
        .catch(fail);
    else if (editing?.enabled && readDroppedImage)
      void editing
        .importImage((context) => readDroppedImage(source, context))
        .finally(() => source.close())
        .catch(fail);
    else {
      void source.close().catch(fail);
      fail();
    }
  });
  const reportFailure = useEffectEvent(fail);
  useEffect(() => {
    if (!listenDrops) return;
    let active = true;
    let stop: (() => void) | undefined;
    void listenDrops(
      (source) => {
        if (active) receive(source);
        else void source.close().catch(() => {});
      },
      () => {
        if (active) reportFailure();
      },
    )
      .then((unsubscribe) => {
        if (active) stop = unsubscribe;
        else unsubscribe();
      })
      .catch(() => {
        if (active) reportFailure();
      });
    return () => {
      active = false;
      stop?.();
    };
  }, [listenDrops]);
  return (
    <section
      {...section}
      onDragOver={(event) => {
        if (openFile && event.dataTransfer.types.includes('Files'))
          event.preventDefault();
      }}
      onDrop={(event) => {
        if (!openFile || !event.dataTransfer.files.length) return;
        event.preventDefault();
        const files = Array.from(event.dataTransfer.files);
        const image = files.find((file) => isImage(file.name, file.type));
        if (!image) openFile(files[0]!);
        else if (decorations?.draft?.kind === 'image') {
          if (files.length === 1) void decorations.importImage(image);
          else decorations.rejectImage();
        } else if (!editing?.enabled) fail();
        else if (files.length !== 1) editing.rejectImageDrop();
        else void editing.importImage(image);
      }}
    />
  );
}
