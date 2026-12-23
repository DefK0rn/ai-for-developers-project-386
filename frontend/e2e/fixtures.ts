import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base } from '@playwright/test';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(currentDir, '..');
const backendDir = path.resolve(frontendDir, '..', 'backend');

const OWNER_SECRET = 'e2e-owner-secret';
const FIXED_NOW = '2026-01-15T10:00:00Z';

export interface AppServer {
  baseURL: string;
  apiURL: string;
  ownerSecret: string;
  ownerHeaders: Record<string, string>;
  databasePath: string;
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port =
        typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

function captureLogs(process: ChildProcess): () => string {
  let output = '';
  process.stdout?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  process.stderr?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  return () => output;
}

async function waitForHttp(
  url: string,
  process: ChildProcess,
  logs: () => string,
): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (process.exitCode !== null) {
      throw new Error(`Process exited early while waiting for ${url}: ${logs()}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Server is not ready yet.
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  }
  throw new Error(`Timed out waiting for ${url}: ${logs()}`);
}

function stopProcess(process: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (process.exitCode !== null || process.signalCode !== null) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      if (process.exitCode === null) {
        process.kill('SIGKILL');
      }
    }, 3_000);
    timer.unref();
    process.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    process.kill('SIGTERM');
  });
}

async function startApp(): Promise<{
  app: AppServer;
  stop: () => Promise<void>;
}> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendar-e2e-'));
  const databasePath = path.join(tempDir, 'calendar.sqlite3');
  const backendPort = await getFreePort();
  const frontendPort = await getFreePort();

  const backendEnv = {
    ...process.env,
    OWNER_SECRET,
    DATABASE_PATH: databasePath,
    OWNER_TIMEZONE: 'Europe/Moscow',
    OWNER_WORKING_HOURS: 'Mon-Fri 09:00-18:00',
    FIXED_NOW,
  };
  const backend = spawn(
    path.join(backendDir, '.venv', 'bin', 'python'),
    [
      '-m',
      'uvicorn',
      'app.main:app',
      '--host',
      '127.0.0.1',
      '--port',
      String(backendPort),
      '--log-level',
      'warning',
    ],
    {
      cwd: backendDir,
      env: backendEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const backendLogs = captureLogs(backend);

  const frontend = spawn(
    path.join(frontendDir, 'node_modules', '.bin', 'vite'),
    [
      '--host',
      '127.0.0.1',
      '--port',
      String(frontendPort),
      '--strictPort',
    ],
    {
      cwd: frontendDir,
      env: {
        ...process.env,
        API_PROXY_TARGET: `http://127.0.0.1:${backendPort}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const frontendLogs = captureLogs(frontend);

  const apiURL = `http://127.0.0.1:${backendPort}`;
  const baseURL = `http://127.0.0.1:${frontendPort}`;
  try {
    await waitForHttp(`${apiURL}/api/health`, backend, backendLogs);
    await waitForHttp(baseURL, frontend, frontendLogs);
  } catch (error) {
    await Promise.all([stopProcess(frontend), stopProcess(backend)]);
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }

  return {
    app: {
      baseURL,
      apiURL,
      ownerSecret: OWNER_SECRET,
      ownerHeaders: { 'X-Owner-Token': OWNER_SECRET },
      databasePath,
    },
    stop: async () => {
      await Promise.all([stopProcess(frontend), stopProcess(backend)]);
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export const test = base.extend<{}, { app: AppServer }>({
  app: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const started = await startApp();
      await use(started.app);
      await started.stop();
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
