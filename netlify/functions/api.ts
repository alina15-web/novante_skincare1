// Netlify Function serving the Express API: /api/* is redirected here (see netlify.toml); the static site is served from dist/.
import serverless from 'serverless-http';

process.env.SERVERLESS_RUNTIME = '1';

type Handler = ReturnType<typeof serverless>;
let handlerPromise: Promise<Handler> | null = null;

function getHandler(): Promise<Handler> {
  if (!handlerPromise) {
    // Imported lazily so SERVERLESS_RUNTIME is set before server.ts reads it.
    handlerPromise = import('../../server.js').then(({ createApp }) => {
      const app = createApp();
      return serverless(app, {
        // A direct call to the function URL carries its prefix: map it back to /api.
        request(req: { url?: string }) {
          if (req.url?.startsWith('/.netlify/functions/api')) {
            req.url = '/api' + req.url.slice('/.netlify/functions/api'.length);
          }
        },
      });
    });
  }
  return handlerPromise;
}

export const handler = async (event: unknown, context: unknown) => {
  const handle = await getHandler();
  return handle(event as never, context as never);
};
