import { Router } from 'express';
import type { RequestHandler } from 'express';
import { streamEvents, getEventStreamStatus } from '../controllers/eventStreamController.js';
import { requireJwtAuth } from '../middleware/jwtAuth.js';
import { requireApiKey } from '../middleware/auth.js';
import { agentSolvencyRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validation.js';
import {
  emptyEventBodySchema,
  emptyEventParamsSchema,
  emptyEventQuerySchema,
  streamEventsQuerySchema,
} from '../schemas/eventSchemas.js';

const router = Router();

const authorizeEventStream: RequestHandler = (req, res, next) => {
  // Return the promise: Express only turns a rejected auth check into a 401 if it sees it.
  if (req.query.topic === 'public-solvency') {
    return agentSolvencyRateLimiter(req, res, next);
  }
  return requireJwtAuth(req, res, next);
};

/**
 * @swagger
 * /events/stream:
 *   get:
 *     summary: SSE stream for real-time loan events
 *     description: >
 *       Server-Sent Events endpoint for real-time loan event push.
 *       Auth MUST be provided via the Authorization: Bearer <token> header,
 *       except for `topic=public-solvency`, which is public and emits only a
 *       generic refresh signal when an agent-vault event is indexed.
 *       Borrowers receive only their own events; optional `?borrower=G...`
 *       must match the authenticated wallet.
 *       Admin users receive all events when borrower is omitted.
 *       Supports replay on reconnect via `Last-Event-ID` header.
 *       Since native EventSource does not support custom headers, clients
 *       should use fetch with ReadableStream to connect.
 *     tags: [Events]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: borrower
 *         schema:
 *           type: string
 *         description: >
 *           Borrower's Stellar address. When provided, only events for this
 *           borrower are streamed (JWT must match). When omitted, all events
 *           are streamed (admin JWT required).
 *       - in: query
 *         name: topic
 *         schema:
 *           type: string
 *           enum: [public-solvency]
 *         description: Public vault refresh-only stream; does not expose loan events.
 *       - in: header
 *         name: Last-Event-ID
 *         schema:
 *           type: string
 *         description: >
 *           The ID of the last processed SSE event; server replays newer
 *           events on reconnect.
 *     responses:
 *       200:
 *         description: Server-Sent Events stream (text/event-stream)
 *         content:
 *           text/event-stream:
 *             schema:
 *               $ref: '#/components/schemas/ServerSentEventStream'
 *       401:
 *         description: Missing or invalid authentication
 */
router.get(
  '/stream',
  authorizeEventStream,
  validateParams(emptyEventParamsSchema),
  validateQuery(streamEventsQuerySchema),
  validateBody(emptyEventBodySchema),
  streamEvents,
);

/**
 * @swagger
 * /events/status:
 *   get:
 *     summary: Get SSE connection counts
 *     description: >
 *       Returns current SSE connection statistics. Requires an `admin:indexer`
 *       scoped API key.
 *     tags: [Events]
 *     security:
 *       - ApiKeyAuth: []
 *     responses:
 *       200:
 *         description: Connection counts retrieved
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EventStreamStatusResponse'
 *       401:
 *         description: Missing or invalid API key
 */
router.get(
  '/status',
  requireApiKey('admin:indexer'),
  validateParams(emptyEventParamsSchema),
  validateQuery(emptyEventQuerySchema),
  validateBody(emptyEventBodySchema),
  getEventStreamStatus,
);

export default router;
