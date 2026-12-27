export { prisma, disconnectDatabase } from './client';
export { loadRootEnv } from './env';
export { DomainError } from './errors';
export * from './simulation/simulation-service';
export * from './simulation/engine-config';

/** Each attempted provider request consumes one unit, including retries. */
export const reserveAiCall = `
local total = tonumber(redis.call('GET', KEYS[1]) or '0')
local used = tonumber(redis.call('GET', KEYS[2]) or '0')
if total >= tonumber(ARGV[1]) or used >= tonumber(ARGV[2]) then return 0 end
for _, key in ipairs(KEYS) do
  redis.call('INCR', key)
  redis.call('EXPIRE', key, 172800)
end
return 1
`;
