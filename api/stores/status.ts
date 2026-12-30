import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStoreStatus } from '../../server/handlers.js';
import { handleVercelPost } from '../../server/vercelAdapter.js';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await handleVercelPost(req, res, handleStoreStatus);
}
