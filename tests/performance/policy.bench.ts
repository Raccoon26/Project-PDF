import { test } from 'vitest';
import { assertJobActive } from '@pdf/core';
import { testJobContext } from '@pdf/testing';
const context = testJobContext();
test('foundation policy overhead (not a PDF performance claim)', async ({
  bench,
}) => {
  await bench('validate bounded active job', () =>
    assertJobActive(context),
  ).run();
});
