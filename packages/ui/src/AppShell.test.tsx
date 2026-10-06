// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppShell } from './AppShell';
import { localeStorageKey, messages } from '@pdf/i18n';
afterEach(() => {
  cleanup();
  localStorage.clear();
});
it('renders translated Web placeholder and explicit no-tools notice', () => {
  render(<AppShell platform="web" initialLocale="ja" />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    messages.ja.privacy,
  );
  expect(screen.getByText(messages.ja.foundationBody)).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
it('allows Desktop language changes and persists the choice across mounts', async () => {
  localStorage.setItem(localeStorageKey, 'en');
  const user = userEvent.setup();
  const view = render(<AppShell platform="desktop" />);
  await user.selectOptions(screen.getByRole('combobox'), 'ko');
  await waitFor(() => expect(document.documentElement.lang).toBe('ko'));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    messages.ko.privacy,
  );
  expect(localStorage.getItem(localeStorageKey)).toBe('ko');
  view.unmount();
  render(<AppShell platform="desktop" />);
  expect(screen.getByText(messages.ko.offline)).toBeTruthy();
});
