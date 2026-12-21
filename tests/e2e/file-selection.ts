import { expect, type Locator } from '@playwright/test';

// Playwright can inject a file even into a disabled SSR input. A real file
// selection requires the existing enabled state, after hydration or busy work.
export async function selectLocalFiles(
  input: Locator,
  files: Parameters<Locator['setInputFiles']>[0],
): Promise<void> {
  await expect(input).toBeEnabled();
  await input.setInputFiles(files);
}
