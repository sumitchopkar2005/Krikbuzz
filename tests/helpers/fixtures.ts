import bcrypt from 'bcrypt';
import type { PlayerRole } from '@prisma/client';
import { disconnectDatabase, prisma } from '../../packages/database/src/index';

/**
 * Test fixtures for the dedicated `krikbuzz_test` database.
 *
 * Every integration / contract test file calls `resetDatabase()` and
 * `seedBaseFixtures()` in `beforeAll` so files stay independent of each other.
 */

const BCRYPT_ROUNDS = 10;

export const TEST_ADMIN = { email: 'admin@test.krikbuzz.local', password: 'Admin@12345', name: 'Test Admin' } as const;
export const TEST_FAN = { email: 'fan@test.krikbuzz.local', password: 'Fan@12345', name: 'Test Fan' } as const;

/** 11-player balanced XI: 4 batters, 1 keeper, 2 all-rounders, 4 bowlers. */
const XI_ROLES: PlayerRole[] = [
  'BATTER',
  'BATTER',
  'BATTER',
  'BATTER',
  'WICKETKEEPER',
  'ALL_ROUNDER',
  'ALL_ROUNDER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
];

/** 15-player squad used for the stronger fixture sides. */
const SQUAD_ROLES: PlayerRole[] = [...XI_ROLES, 'BATTER', 'ALL_ROUNDER', 'BOWLER', 'BOWLER'];

export interface SeededTeam {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  playerIds: string[];
  players: Array<{ id: string; fullName: string; role: PlayerRole }>;
}

export interface BaseFixtures {
  users: {
    admin: { id: string; email: string; password: string; name: string };
    fan: { id: string; email: string; password: string; name: string };
  };
  teams: {
    home: SeededTeam;
    away: SeededTeam;
    reserve: SeededTeam;
    weak: SeededTeam;
  };
  matches: {
    demo: string;
    short: string;
    invalidSquad: string;
  };
}

/** Truncate every application table (keeps `_prisma_migrations`). */
export async function resetDatabase(): Promise<void> {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const list = tables.map((table) => `"${table.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

async function createTeam(
  slug: string,
  name: string,
  shortName: string,
  roles: PlayerRole[],
  colors: { primary: string; secondary: string; logo: string; venue: string },
): Promise<SeededTeam> {
  const team = await prisma.team.create({
    data: {
      slug,
      name,
      shortName,
      primaryColor: colors.primary,
      secondaryColor: colors.secondary,
      logo: `/logos/${colors.logo}.svg`,
      description: `${name} are a synthetic franchise created for automated tests.`,
      homeVenue: colors.venue,
      isSynthetic: true,
    },
  });

  const players: SeededTeam['players'] = [];
  for (let index = 0; index < roles.length; index += 1) {
    const role = roles[index]!;
    const created = await prisma.player.create({
      data: {
        teamId: team.id,
        fullName: `${shortName} Player ${String(index + 1).padStart(2, '0')}`,
        role,
        battingStyle: index % 3 === 0 ? 'Left-hand bat' : 'Right-hand bat',
        bowlingStyle:
          role === 'BATTER' || role === 'WICKETKEEPER'
            ? null
            : index % 2 === 0
              ? 'Right-arm fast'
              : 'Slow left-arm orthodox',
        jerseyNumber: index + 1,
        squadOrder: index + 1,
        isSynthetic: true,
      },
    });
    players.push({ id: created.id, fullName: created.fullName, role: created.role });
  }

  return { id: team.id, slug, name, shortName, playerIds: players.map((player) => player.id), players };
}

async function createUser(email: string, name: string, password: string, role: 'fan' | 'admin') {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role,
      preferences: { create: { theme: 'system', notificationsEnabled: true, liveRefreshEnabled: true } },
    },
  });
  return { id: user.id, email, password, name };
}

export async function seedBaseFixtures(): Promise<BaseFixtures> {
  const admin = await createUser(TEST_ADMIN.email, TEST_ADMIN.name, TEST_ADMIN.password, 'admin');
  const fan = await createUser(TEST_FAN.email, TEST_FAN.name, TEST_FAN.password, 'fan');

  const home = await createTeam('fixture-hawks', 'Fixture Hawks', 'FHK', SQUAD_ROLES, {
    primary: '#0E3B5C',
    secondary: '#F2B441',
    logo: 'hawks',
    venue: 'Fixture Oval (Simulated)',
  });
  const away = await createTeam('fixture-dynamos', 'Fixture Dynamos', 'FDY', SQUAD_ROLES, {
    primary: '#5B1E3A',
    secondary: '#F4C95D',
    logo: 'dynamos',
    venue: 'Fixture Arena (Simulated)',
  });
  const reserve = await createTeam('fixture-nomads', 'Fixture Nomads', 'FND', SQUAD_ROLES, {
    primary: '#1F3A5F',
    secondary: '#7FD3C4',
    logo: 'nomads',
    venue: 'Fixture Park (Simulated)',
  });
  // Deliberately short squad (4 players) — selecting a full XI must fail.
  const weak = await createTeam('fixture-minnows', 'Fixture Minnows', 'FMW', XI_ROLES.slice(0, 4), {
    primary: '#3A2B5F',
    secondary: '#D9B8FF',
    logo: 'cobras',
    venue: 'Fixture Green (Simulated)',
  });

  const now = new Date();

  await prisma.match.create({
    data: {
      publicId: 'demo',
      title: 'Fixture Hawks vs Fixture Dynamos — Live Demo',
      format: 'T20',
      oversPerInnings: 20,
      maxOversPerBowler: 4,
      venue: 'Fixture Oval (Simulated)',
      status: 'UPCOMING',
      scheduledStart: now,
      isSimulated: true,
      isFeatured: true,
      homeTeamId: home.id,
      awayTeamId: away.id,
    },
  });

  await prisma.match.create({
    data: {
      publicId: 'short',
      title: 'Fixture Hawks vs Fixture Dynamos — Short Format',
      format: 'T20',
      oversPerInnings: 2,
      maxOversPerBowler: 1,
      venue: 'Fixture Oval (Simulated)',
      status: 'UPCOMING',
      scheduledStart: now,
      isSimulated: true,
      isFeatured: false,
      homeTeamId: home.id,
      awayTeamId: away.id,
    },
  });

  await prisma.match.create({
    data: {
      publicId: 'invalid-squad',
      title: 'Fixture Minnows vs Fixture Dynamos — Invalid Squad',
      format: 'T20',
      oversPerInnings: 20,
      maxOversPerBowler: 4,
      venue: 'Fixture Green (Simulated)',
      status: 'UPCOMING',
      scheduledStart: now,
      isSimulated: true,
      isFeatured: false,
      homeTeamId: weak.id,
      awayTeamId: away.id,
    },
  });

  return {
    users: { admin, fan },
    teams: { home, away, reserve, weak },
    matches: { demo: 'demo', short: 'short', invalidSquad: 'invalid-squad' },
  };
}

export async function disconnectTestDatabase(): Promise<void> {
  await disconnectDatabase();
}
