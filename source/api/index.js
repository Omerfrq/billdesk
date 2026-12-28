// Runs Billdesk on Vercel. Everyone brings their own key, so a key set on the host is never used.
import { handler } from '../server/index.js';

export default handler(false);
