/**
 * Idempotent seed for Krikbuzz Live.
 *
 * - Teams, squads, users and fixtures are created only when missing.
 * - The `demo` match is never reset: existing cycles, deliveries and history stay intact.
 * - Historical matches are simulated to completion through the same transactional
 *   orchestrator the live simulator uses, with backdated timestamps.
 *
 * Run: pnpm db:seed
 */
import bcrypt from 'bcrypt';
import type { Team } from '@prisma/client';
import { prisma } from '../client';
import { stepMatchOnce } from '../simulation/simulation-service';
import {
  DEMO_OPPONENTS,
  generateSquad,
  SEED_HISTORICAL_FIXTURES,
  SEED_TEAMS,
  SEED_UPCOMING_FIXTURES,
  type SeedFixture,
} from './data';

const BCRYPT_ROUNDS = 12;

function log(message: string): void {
  console.log(`[seed] ${message}`);
}

async function seedTeams(): Promise<Map<string, Team>> {
  const bySlug = new Map<string, Team>();
  for (const team of SEED_TEAMS) {
    const existing = await prisma.team.findUnique({ where: { slug: team.slug } });
    const record = existing
      ? await prisma.team.update({
          where: { id: existing.id },
          // Keep the crest path aligned with the logoKey catalogue (hawks, dynamos, ...).
          data: { logo: `/logos/${team.logoKey}.svg` },
        })
      : await prisma.team.create({
          data: {
            slug: team.slug,
            name: team.name,
            shortName: team.shortName,
            primaryColor: team.primaryColor,
            secondaryColor: team.secondaryColor,
            logo: `/logos/${team.logoKey}.svg`,
            description: team.description,
            homeVenue: team.homeVenue,
            isSynthetic: true,
          },
        });
    bySlug.set(team.slug, record);

    const teamIndex = SEED_TEAMS.findIndex((t) => t.slug === team.slug);
    const squad = generateSquad(teamIndex);
    let created = 0;
    for (const player of squad) {
      const found = await prisma.player.findUnique({
        where: { teamId_fullName: { teamId: record.id, fullName: player.fullName } },
        select: { id: true },
      });
      if (found) continue;
      await prisma.player.create({
        data: {
          teamId: record.id,
          fullName: player.fullName,
          role: player.role,
          battingStyle: player.battingStyle,
          bowlingStyle: player.bowlingStyle,
          jerseyNumber: player.jerseyNumber,
          squadOrder: player.squadOrder,
          isSynthetic: true,
        },
      });
      created += 1;
    }
    log(`Team ${record.name} ready (${existing ? 'existing' : 'created'}${created ? `, +${created} players` : ''})`);
  }
  return bySlug;
}

async function seedUser(email: string, name: string, password: string, role: 'fan' | 'admin'): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  if (existing) {
    log(`User ${normalized} already exists (role ${existing.role})`);
    return;
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await prisma.user.create({
    data: {
      email: normalized,
      name,
      passwordHash,
      role,
      preferences: { create: { theme: 'system', liveRefreshEnabled: true, notificationsEnabled: true } },
    },
  });
  log(`Created ${role} user ${normalized}`);
}

async function main(): Promise<void> {
  const started = Date.now();
  const teams = await seedTeams();

  await seedUser(
    process.env.SEED_ADMIN_EMAIL ?? 'admin@krikbuzz.test',
    'Krikbuzz Admin',
    process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345',
    'admin',
  );
  await seedUser(
    process.env.SEED_FAN_EMAIL ?? 'fan@krikbuzz.test',
    'Demo Fan',
    process.env.SEED_FAN_PASSWORD ?? 'Fan@12345',
    'fan',
  );

  const now = new Date();
  const home = teams.get(DEMO_OPPONENTS.homeSlug)!;
  const away = teams.get(DEMO_OPPONENTS.awaySlug)!;

  // ---------------------------------------------------------------------
  // Always-live demo match. Never reset once created.
  // ---------------------------------------------------------------------
  let demo = await prisma.match.findUnique({ where: { publicId: 'demo' } });
  if (!demo) {
    demo = await prisma.match.create({
      data: {
        publicId: 'demo',
        title: `${home.name} vs ${away.name} — Live Demo`,
        format: 'T20',
        oversPerInnings: 20,
        maxOversPerBowler: 4,
        venue: home.homeVenue ?? 'Harbour Oval (Simulated)',
        status: 'UPCOMING',
        scheduledStart: now,
        isSimulated: true,
        isFeatured: true,
        homeTeamId: home.id,
        awayTeamId: away.id,
      },
    });
    log('Created demo match');
  }
  const demoCycles = await prisma.matchCycle.count({ where: { matchId: demo.id } });
  if (demoCycles === 0) {
    const first = await stepMatchOnce('demo');
    log(`Started demo cycle ${first.cycleNumber} with delivery seq ${first.seq}`);
  } else {
    log(`Demo match preserved (${demoCycles} cycle(s), lastSeq ${demo.lastSeq})`);
  }

  // ---------------------------------------------------------------------
  // Upcoming fixtures
  // ---------------------------------------------------------------------
  async function createFixture(fixture: SeedFixture): Promise<{ id: string; publicId: string; created: boolean }> {
    const existing = await prisma.match.findUnique({ where: { publicId: fixture.publicId } });
    if (existing) return { id: existing.id, publicId: existing.publicId, created: false };
    const fixtureHome = teams.get(fixture.homeSlug)!;
    const fixtureAway = teams.get(fixture.awaySlug)!;
    const offsetMs = fixture.daysFromNow * 24 * 60 * 60 * 1000 + (fixture.hoursOffset ?? 0) * 60 * 60 * 1000;
    const scheduled = new Date(now.getTime() + offsetMs);
    scheduled.setUTCMinutes(0, 0, 0);
    const created = await prisma.match.create({
      data: {
        publicId: fixture.publicId,
        title: fixture.title,
        format: 'T20',
        oversPerInnings: 20,
        maxOversPerBowler: 4,
        venue: fixtureHome.homeVenue ?? `${fixtureHome.name} Ground (Simulated)`,
        status: 'UPCOMING',
        scheduledStart: scheduled,
        isSimulated: true,
        homeTeamId: fixtureHome.id,
        awayTeamId: fixtureAway.id,
      },
    });
    return { id: created.id, publicId: created.publicId, created: true };
  }

  for (const fixture of SEED_UPCOMING_FIXTURES) {
    const result = await createFixture(fixture);
    if (result.created) log(`Created upcoming fixture ${fixture.publicId}`);
  }

  // ---------------------------------------------------------------------
  // Historical completed fixtures (simulated to completion, backdated)
  // ---------------------------------------------------------------------
  for (const fixture of SEED_HISTORICAL_FIXTURES) {
    const result = await createFixture(fixture);
    if (!result.created) {
      log(`Historical fixture ${fixture.publicId} already exists — preserved`);
      continue;
    }
    const match = await prisma.match.findUniqueOrThrow({ where: { publicId: fixture.publicId } });
    let cursor = new Date(match.scheduledStart.getTime() + 15 * 60 * 1000);
    let steps = 0;
    let done = false;
    while (steps < 900 && !done) {
      const step = await stepMatchOnce(fixture.publicId, { now: cursor });
      steps += 1;
      if (step.result || step.matchStatus === 'completed') {
        done = true;
        log(`Simulated ${fixture.publicId}: ${step.result?.summary ?? 'completed'} in ${steps} deliveries`);
      }
      cursor = new Date(cursor.getTime() + 22_000 + (steps % 7) * 3_500);
    }
    if (!done) {
      log(`WARNING: ${fixture.publicId} did not complete within ${steps} deliveries`);
    }
  }

  log(`Seed finished in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

main()
  .catch((error) => {
    console.error('[seed] Failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
