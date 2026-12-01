import serverless from 'serverless-http';
import { app } from '../../src/server/app';

const serverlessHandler = serverless(app, {
  binary: ['image/*', 'application/pdf', 'application/octet-stream'],
});

interface NetlifyEvent {
  path?: string;
  rawUrl?: string;
  [key: string]: unknown;
}

function normalizeApiPath(rawPath: string): string {
  const pathStr = rawPath || '/';
  if (pathStr.startsWith('/.netlify/functions/api')) {
    const rest = pathStr.slice('/.netlify/functions/api'.length);
    if (!rest || rest === '/') return '/api';
    if (rest.startsWith('/api/') || rest === '/api') return rest;
    return `/api${rest.startsWith('/') ? rest : `/${rest}`}`;
  }
  if (pathStr.startsWith('/api/') || pathStr === '/api') {
    return pathStr;
  }
  return `/api${pathStr.startsWith('/') ? pathStr : `/${pathStr}`}`;
}

export const handler = async (event: NetlifyEvent, context: Record<string, unknown>) => {
  const normalizedPath = normalizeApiPath(event.path || '/');
  const nextEvent: NetlifyEvent = {
    ...event,
    path: normalizedPath,
  };

  if (typeof event.rawUrl === 'string') {
    try {
      const parsed = new URL(event.rawUrl);
      parsed.pathname = normalizedPath;
      nextEvent.rawUrl = parsed.toString();
    } catch {
      // Abaikan jika rawUrl bukan URL penuh
    }
  }

  return serverlessHandler(nextEvent as never, context as never);
};
