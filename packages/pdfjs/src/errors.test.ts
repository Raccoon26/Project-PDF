import { expect, it } from 'vitest';
import { mapPdfJsError } from './errors';
it.each([
  ['InvalidPDFException', 'private path', 'corrupted-pdf'],
  ['RenderingCancelledException', '', 'cancelled'],
  ['Error', 'unsupported encryption method', 'unsupported-encryption'],
  ['PasswordException', '', 'password-required'],
  ['MissingPDFException', '', 'file-read'],
  ['Error', 'unsupported feature', 'unsupported-feature'],
  ['Error', 'out of memory', 'resource-limit'],
  ['Error', 'document secret', 'internal'],
])('maps %s without leaking messages', (name, message, expected) => {
  const error = new Error(message);
  error.name = name;
  expect(mapPdfJsError(error)).toMatchObject({
    code: expected,
    message: expected,
  });
});
