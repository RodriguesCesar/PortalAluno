import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { logger } from '../../../../Contexts/Shared/Logger';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

function getOrCreateRequestId(request: Request): string {
  const fromHeader = request.headers['x-request-id'];
  if (typeof fromHeader === 'string' && fromHeader.trim().length > 0) {
    return fromHeader.trim();
  }

  return randomUUID();
}

export function requestIdMiddleware(request: Request, response: Response, next: NextFunction): void {
  const requestId = getOrCreateRequestId(request);
  request.requestId = requestId;
  response.setHeader('x-request-id', requestId);
  next();
}

export function requestLoggingMiddleware(request: Request, response: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();

  response.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;

    logger.info('HTTP request completed', {
      requestId: request.requestId,
      method: request.method,
      path: request.originalUrl,
      statusCode: response.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      ip: request.ip
    });
  });

  next();
}
