import type { NextFunction, Request, Response } from 'express';

// Hard cap on concurrent in-flight requests. Excess traffic gets a fast 503
// instead of piling up and exhausting memory/file descriptors.
const MAX_CONCURRENT = Number(process.env.API_MAX_CONCURRENT || 150);
let inFlight = 0;

export function concurrencyGuard(req: Request, res: Response, next: NextFunction): void {
  // Always allow health/readiness probes so orchestrators can observe the API.
  if (req.path === '/api/health' || req.path === '/api/ready') {
    next();
    return;
  }

  if (inFlight >= MAX_CONCURRENT) {
    res.status(503).set('Retry-After', '1').json({
      error: { code: 'SERVICE_OVERLOADED', message: 'Server is busy; retry shortly.' },
    });
    return;
  }

  inFlight += 1;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    inFlight = Math.max(0, inFlight - 1);
  };
  res.on('finish', release);
  res.on('close', release);
  next();
}

export function getInFlightCount(): number {
  return inFlight;
}
