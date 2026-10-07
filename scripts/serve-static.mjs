// Test-only static host: honors generated Cloudflare-style security headers.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory = resolve(process.argv[2] ?? 'apps/web/dist');
const port = Number(process.argv[3] ?? 4321);
const headers = {};
try {
  for (const line of (
    await readFile(resolve(directory, '_headers'), 'utf8')
  ).split('\n')) {
    const match = /^ {2}([^:]+): (.+)$/.exec(line);
    if (match) headers[match[1]] = match[2];
  }
} catch {
  /* Desktop assets use Tauri's CSP in the native runtime. */
}
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.xml': 'application/xml',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(
      new URL(request.url, 'http://localhost').pathname,
    );
    let path = resolve(directory, `.${pathname}`);
    if (path !== directory && !path.startsWith(directory + sep)) {
      response.writeHead(403).end();
      return;
    }
    if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
    const body = await readFile(path);
    response
      .writeHead(200, {
        ...headers,
        'Content-Type': types[extname(path)] ?? 'application/octet-stream',
      })
      .end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () =>
  console.log(`Static validation server listening on port ${port}`),
);
