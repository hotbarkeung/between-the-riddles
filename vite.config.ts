import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {
  handleRiddleHealthRequest,
  handleRiddlePostRequest,
} from './server/openrouterRiddle.ts';

function readNodeBody(req: IncomingMessage, maxBytes = 24_576): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function sendWebResponse(res: ServerResponse, webRes: Response): Promise<void> {
  res.statusCode = webRes.status;
  webRes.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const body = await webRes.text();
  res.end(body);
}

function createRiddleApiPlugin(env: Record<string, string>): Plugin {
  const attachMiddleware = (middlewares: {
    use: (
      path: string,
      handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void
    ) => void;
  }) => {
    middlewares.use('/api/riddle', (req, res, next) => {
      const serverEnv = {
        OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY ?? env.OPENROUTER_API_KEY,
        OPENROUTER_MODEL: process.env.OPENROUTER_MODEL ?? env.OPENROUTER_MODEL,
      };

      if (req.method === 'GET') {
        void sendWebResponse(res, handleRiddleHealthRequest(serverEnv));
        return;
      }

      if (req.method === 'POST') {
        void (async () => {
          try {
            const body = await readNodeBody(req);
            const origin =
              typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
            const webReq = new Request('http://localhost/api/riddle', {
              method: 'POST',
              headers: {
                'Content-Type': req.headers['content-type'] ?? 'application/json',
                ...(origin ? { Origin: origin } : {}),
              },
              body,
            });
            const webRes = await handleRiddlePostRequest(webReq, { env: serverEnv });
            await sendWebResponse(res, webRes);
          } catch (err) {
            console.error('[vite-api] Failed to handle /api/riddle:', err);
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                ok: false,
                code: 'BAD_REQUEST',
                error: 'Invalid or oversized request.',
                retryable: false,
              })
            );
          }
        })();
        return;
      }

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      next();
    });
  };

  return {
    name: 'riddle-api-middleware',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(({ mode }) => {
  // Prefix '' loads OPENROUTER_API_KEY strictly into Node config; Vite still only exposes VITE_* to client code.
  const serverEnv = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss(), createRiddleApiPlugin(serverEnv)],
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
