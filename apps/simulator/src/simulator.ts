import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { prisma, stepMatchOnce, type SimulationEventPayload } from '@krikbuzz/database';
import { env, isPauseAllowed } from './config';
import { SimulatorLeader } from './leader';
import { EventPublisher } from './publisher';
import { logger } from './runtime';

export interface SimulatorOptions {
  /** Override for tests: run a fixed number of ticks then stop. */
  maxTicks?: number;
  /** Override for tests: skip the leadership lock. */
  skipLeadership?: boolean;
  onTick?: (info: {
    tick: number;
    seq: number | null;
    cycleNumber: number | null;
    paused: boolean;
    durationMs: number;
  }) => void;
}

export class SimulatorDaemon {
  private readonly instanceId: string;
  private readonly leader = new SimulatorLeader();
  private readonly publisher = new EventPublisher();
  private running = false;
  private timer: NodeJS.Timeout | null = null;
  private tickInFlight: Promise<void> | null = null;
  private tick = 0;
  private startedAt = new Date();
  private lastSeq: number | null = null;
  private stopRequested = false;

  constructor(private readonly options: SimulatorOptions = {}) {
    this.instanceId = env.SIMULATOR_INSTANCE_ID || `sim-${hostname()}-${process.pid}-${randomBytes(3).toString('hex')}`;
  }

  get id(): string {
    return this.instanceId;
  }

  private async writeHeartbeat(tickAt: Date): Promise<void> {
    await prisma.simulatorHeartbeat.upsert({
      where: { matchId: env.SIMULATOR_MATCH_ID },
      create: {
        matchId: env.SIMULATOR_MATCH_ID,
        instanceId: this.instanceId,
        intervalMs: env.SIMULATOR_INTERVAL_MS,
        lastSeq: this.lastSeq,
        lastTickAt: tickAt,
        startedAt: this.startedAt,
      },
      update: {
        instanceId: this.instanceId,
        intervalMs: env.SIMULATOR_INTERVAL_MS,
        lastSeq: this.lastSeq,
        lastTickAt: tickAt,
      },
    });
  }

  private async isPausedByControl(): Promise<boolean> {
    if (!isPauseAllowed) return false;
    try {
      const control = await prisma.simulatorControl.findUnique({ where: { matchId: env.SIMULATOR_MATCH_ID } });
      return control?.desiredState === 'PAUSED';
    } catch {
      return false;
    }
  }

  private async runTick(): Promise<void> {
    const tickStarted = Date.now();
    const now = new Date();
    try {
      const paused = await this.isPausedByControl();
      if (paused) {
        await this.writeHeartbeat(now);
        this.options.onTick?.({
          tick: this.tick,
          seq: this.lastSeq,
          cycleNumber: null,
          paused: true,
          durationMs: Date.now() - tickStarted,
        });
        return;
      }
      const publish = (payload: SimulationEventPayload) => this.publisher.publish(payload);
      const step = await stepMatchOnce(env.SIMULATOR_MATCH_ID, { now, publish });
      this.lastSeq = step.lastSeq;
      await this.writeHeartbeat(now);
      if (step.cycleStarted) {
        logger.info({ cycleNumber: step.cycleNumber, cycleId: step.cycleId, seq: step.seq }, 'Started new match cycle');
      }
      if (step.result) {
        logger.info({ cycleNumber: step.cycleNumber, result: step.result.summary }, 'Match cycle completed');
      }
      if (this.tick % 20 === 1) {
        logger.info(
          {
            tick: this.tick,
            seq: step.seq,
            cycle: step.cycleNumber,
            innings: step.inningsNumber,
            status: step.matchStatus,
            ms: Date.now() - tickStarted,
          },
          'Delivery generated',
        );
      }
      this.options.onTick?.({
        tick: this.tick,
        seq: step.seq,
        cycleNumber: step.cycleNumber,
        paused: false,
        durationMs: Date.now() - tickStarted,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('was not found')) {
        logger.warn('Demo match not found. Run `pnpm db:seed` to create it; retrying.');
      } else {
        logger.error({ err: message }, 'Simulation tick failed; will retry on the next tick');
      }
      await this.writeHeartbeat(now).catch(() => undefined);
      this.options.onTick?.({
        tick: this.tick,
        seq: this.lastSeq,
        cycleNumber: null,
        paused: false,
        durationMs: Date.now() - tickStarted,
      });
    }
  }

  /** Start the daemon. Resolves only when stop() is called or leadership is lost. */
  async start(): Promise<void> {
    if (this.running) throw new Error('Simulator is already running');
    this.running = true;
    this.stopRequested = false;
    this.startedAt = new Date();

    // Become the single leader (or keep waiting until the current leader exits).
    if (!this.options.skipLeadership) {
      let acquired = false;
      while (!acquired && !this.stopRequested) {
        try {
          acquired = await this.leader.tryAcquire();
        } catch (error) {
          logger.warn(
            { err: error instanceof Error ? error.message : String(error) },
            'Leadership check failed; retrying',
          );
        }
        if (!acquired && !this.stopRequested) {
          logger.info('Another simulator replica holds leadership; standing by');
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
      if (this.stopRequested) {
        this.running = false;
        return;
      }
      this.leader.onLeadershipLost((reason) => {
        if (this.stopRequested) return;
        logger.error({ reason }, 'Lost simulator leadership');
        void this.stop().finally(() => {
          process.exitCode = 1;
        });
      });
    }

    await this.publisher.connect();
    logger.info(
      { instanceId: this.instanceId, intervalMs: env.SIMULATOR_INTERVAL_MS, matchId: env.SIMULATOR_MATCH_ID },
      'Simulator leader started',
    );

    // Ensure a heartbeat exists before the first tick so status is visible immediately.
    await this.writeHeartbeat(new Date()).catch(() => undefined);

    await new Promise<void>((resolve) => {
      const baseTime = Date.now();
      let scheduledSlot = 0;

      const finish = () => {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.running = false;
        resolve();
      };
      this.resolveLoop = finish;

      const schedule = () => {
        if (this.stopRequested) {
          finish();
          return;
        }
        scheduledSlot += 1;
        const target = baseTime + scheduledSlot * env.SIMULATOR_INTERVAL_MS;
        const delay = Math.max(0, target - Date.now());
        this.timer = setTimeout(() => {
          this.tick += 1;
          this.tickInFlight = this.runTick().finally(() => {
            this.tickInFlight = null;
            if (this.options.maxTicks !== undefined && this.tick >= this.options.maxTicks) {
              finish();
              return;
            }
            schedule();
          });
        }, delay);
      };
      schedule();
    });
  }

  private resolveLoop: (() => void) | null = null;

  async stop(): Promise<void> {
    if (this.stopRequested) return;
    this.stopRequested = true;
    logger.info('Stopping simulator');
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.tickInFlight) {
      await this.tickInFlight.catch(() => undefined);
    }
    await this.publisher.close();
    await this.leader.release();
    if (this.resolveLoop) {
      const resolve = this.resolveLoop;
      this.resolveLoop = null;
      resolve();
    }
    this.running = false;
  }

  get isRunning(): boolean {
    return this.running;
  }
}
