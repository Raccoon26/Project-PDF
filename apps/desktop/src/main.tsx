import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '@pdf/ui';
import '@pdf/ui/styles.css';
const root = document.getElementById('root');
if (!root) throw new Error('Missing app root');
createRoot(root).render(
  <StrictMode>
    <AppShell platform="desktop" />
  </StrictMode>,
);
