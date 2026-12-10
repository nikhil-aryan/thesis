import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url && req.url.startsWith('/api/index')) {
    const parsed = new URL(req.url, 'http://localhost');
    const subPath = parsed.searchParams.get('__vercel_path');
    if (subPath !== null) {
      parsed.searchParams.delete('__vercel_path');
      const qs = parsed.searchParams.toString();
      const normalized = subPath.replace(/^\/+/, '');
      req.url = `/api/${normalized}${qs ? `?${qs}` : ''}`;
    }
  }
  return app(
    req as unknown as Parameters<typeof app>[0],
    res as unknown as Parameters<typeof app>[1]
  );
}
