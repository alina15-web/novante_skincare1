// Vercel serverless entry point: every /api/* and /uploads/* request is
// rewritten here (see vercel.json); the static site is served from dist/.
import { createApp } from '../server.js';

export default createApp();
