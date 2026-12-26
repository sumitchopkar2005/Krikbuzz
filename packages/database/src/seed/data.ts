/**
 * Synthetic seed data for Krikbuzz Live.
 * Every team, player, venue and result is fictional and generated for the
 * simulation engine. Nothing here represents real-world cricket data.
 */

export interface SeedTeam {
  slug: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  logoKey: string;
  homeVenue: string;
  description: string;
}

export const SEED_TEAMS: SeedTeam[] = [
  {
    slug: 'harbour-city-hawks',
    name: 'Harbour City Hawks',
    shortName: 'HCH',
    primaryColor: '#0E3B5C',
    secondaryColor: '#F2B441',
    logoKey: 'hawks',
    homeVenue: 'Harbour Oval (Simulated)',
    description:
      'A synthetic coastal franchise built around aggressive top-order batting and a fast-bowling pack that thrives in the powerplay.',
  },
  {
    slug: 'deccan-dynamos',
    name: 'Deccan Dynamos',
    shortName: 'DCD',
    primaryColor: '#5B1E3A',
    secondaryColor: '#F4C95D',
    logoKey: 'dynamos',
    homeVenue: 'Deccan Arena (Simulated)',
    description:
      'A synthetic high-voltage side known for middle-order power hitters and a spin-heavy attack that squeezes the middle overs.',
  },
  {
    slug: 'northern-nomads',
    name: 'Northern Nomads',
    shortName: 'NND',
    primaryColor: '#1F3A5F',
    secondaryColor: '#8CC7E8',
    logoKey: 'nomads',
    homeVenue: 'Northern Ridge Ground (Simulated)',
    description:
      'A synthetic travelling side with a balanced squad, sharp fielding and a habit of taking matches down to the final over.',
  },
  {
    slug: 'coastal-cobras',
    name: 'Coastal Cobras',
    shortName: 'CCB',
    primaryColor: '#0F5C4A',
    secondaryColor: '#B7E4C7',
    logoKey: 'cobras',
    homeVenue: 'Coastline Stadium (Simulated)',
    description:
      'A synthetic franchise with a powerful opening pair and a varied bowling unit that mixes pace with wrist spin.',
  },
  {
    slug: 'capital-comets',
    name: 'Capital Comets',
    shortName: 'CPC',
    primaryColor: '#2C2A6B',
    secondaryColor: '#F28F3B',
    logoKey: 'comets',
    homeVenue: 'Capital Park (Simulated)',
    description:
      'A synthetic city side that relies on all-rounders, with several players contributing in both disciplines.',
  },
  {
    slug: 'desert-falcons',
    name: 'Desert Falcons',
    shortName: 'DSF',
    primaryColor: '#7A3E12',
    secondaryColor: '#F6D6A8',
    logoKey: 'falcons',
    homeVenue: 'Dune Bowl (Simulated)',
    description: 'A synthetic desert franchise with a fearless batting line-up and a wicket-to-wicket bowling attack.',
  },
];

const FIRST_NAMES = [
  'Arjun',
  'Rohan',
  'Kabir',
  'Dev',
  'Ishan',
  'Manav',
  'Nikhil',
  'Aarav',
  'Varun',
  'Siddharth',
  'Yash',
  'Omkar',
  'Rehan',
  'Tejas',
  'Pranav',
  'Aditya',
  'Kunal',
  'Rahul',
  'Sameer',
  'Vihaan',
  'Dhruv',
  'Harish',
  'Jatin',
  'Kartik',
  'Lakshya',
  'Mohit',
  'Naveen',
  'Parth',
  'Raghav',
  'Sahil',
  'Tanmay',
  'Uday',
  'Vikram',
  'Zayan',
  'Aniket',
  'Bhavesh',
  'Chetan',
  'Dinesh',
  'Eshan',
  'Farhan',
  'Gaurav',
  'Hitesh',
  'Imran',
  'Jay',
  'Kiran',
  'Lalit',
  'Mihir',
  'Nitin',
  'Ojas',
  'Pratik',
];

const LAST_NAMES = [
  'Mehta',
  'Iyer',
  'Rao',
  'Khan',
  'Sharma',
  'Nair',
  'Patel',
  'Desai',
  'Verma',
  'Reddy',
  'Joshi',
  'Kulkarni',
  'Malhotra',
  'Chauhan',
  'Bhandari',
  'Sengupta',
  'Pillai',
  'Menon',
  'Kapoor',
  'Bhatia',
  'Sinha',
  'Trivedi',
  'Ghosh',
  'Dutta',
  'Kaur',
  'Gill',
  'Sandhu',
  'Yadav',
  'Mishra',
  'Pande',
  'Saxena',
  'Thakur',
  'Rathi',
  'Solanki',
  'Naidu',
  'Hegde',
  'Barot',
  'DSouza',
  'Fernandes',
  'Mirza',
  'Anand',
  'Bose',
  'Chandra',
  'Dubey',
  'Ganesh',
  'Hegde',
  'Jain',
  'Kohli',
  'Luthra',
  'Mahajan',
  'Nanda',
  'Oberoi',
  'Purohit',
  'Qureshi',
  'Rastogi',
  'Sethi',
  'Talwar',
  'Upadhyay',
  'Vaidya',
  'Wagle',
  'Zaidi',
  'Ahluwalia',
  'Bajaj',
  'Chopra',
  'Dhillon',
  'Eapen',
  'Fotedar',
  'Gulati',
  'Handa',
  'Inamdar',
  'Jha',
  'Kamble',
  'Lodha',
  'Mathur',
  'Nayak',
  'Ojha',
  'Pandit',
  'Rajan',
  'Sarin',
  'Tiwari',
];

const BOWLING_STYLES = [
  'Right-arm fast',
  'Right-arm medium',
  'Right-arm offbreak',
  'Left-arm orthodox',
  'Left-arm fast-medium',
  'Right-arm legbreak',
];

/** Role layout of a 15-player squad, in squad order. */
const SQUAD_ROLES = [
  'BATTER',
  'BATTER',
  'BATTER',
  'BATTER',
  'BATTER',
  'WICKETKEEPER',
  'WICKETKEEPER',
  'ALL_ROUNDER',
  'ALL_ROUNDER',
  'ALL_ROUNDER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
] as const;

export interface SeedPlayer {
  fullName: string;
  role: (typeof SQUAD_ROLES)[number];
  battingStyle: string;
  bowlingStyle: string | null;
  jerseyNumber: number;
  squadOrder: number;
}

const usedNames = new Set<string>();

function uniqueName(teamIndex: number, playerIndex: number): string {
  let first = (teamIndex * 9 + playerIndex * 3) % FIRST_NAMES.length;
  let last = (teamIndex * 13 + playerIndex * 7) % LAST_NAMES.length;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = `${FIRST_NAMES[first]!} ${LAST_NAMES[last]!}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    last = (last + 1) % LAST_NAMES.length;
    if (last === 0) first = (first + 1) % FIRST_NAMES.length;
  }
  const fallback = `Player ${teamIndex + 1}-${playerIndex + 1}`;
  usedNames.add(fallback);
  return fallback;
}

/** Generate the 15-player synthetic squad for a team. Deterministic. */
export function generateSquad(teamIndex: number): SeedPlayer[] {
  const jerseys = new Set<number>();
  return SQUAD_ROLES.map((role, index) => {
    const fullName = uniqueName(teamIndex, index);
    const globalIndex = teamIndex * 15 + index;
    const battingStyle = globalIndex % 5 === 1 || globalIndex % 9 === 4 ? 'Left-hand bat' : 'Right-hand bat';
    const isBowler = role === 'BOWLER' || role === 'ALL_ROUNDER';
    const bowlingStyle = isBowler ? BOWLING_STYLES[(globalIndex + teamIndex) % BOWLING_STYLES.length]! : null;
    let jersey = ((index * 7 + teamIndex * 5 + 3) % 94) + 1;
    while (jerseys.has(jersey)) jersey = (jersey % 94) + 1;
    jerseys.add(jersey);
    return {
      fullName,
      role,
      battingStyle,
      bowlingStyle,
      jerseyNumber: jersey,
      squadOrder: index + 1,
    };
  });
}

export const DEMO_OPPONENTS = {
  homeSlug: 'harbour-city-hawks',
  awaySlug: 'deccan-dynamos',
} as const;

export interface SeedFixture {
  publicId: string;
  title: string;
  homeSlug: string;
  awaySlug: string;
  daysFromNow: number;
  status: 'UPCOMING' | 'COMPLETED';
  hoursOffset?: number;
}

export const SEED_UPCOMING_FIXTURES: SeedFixture[] = [
  {
    publicId: 'fixture-nomads-vs-cobras',
    title: 'Northern Nomads vs Coastal Cobras',
    homeSlug: 'northern-nomads',
    awaySlug: 'coastal-cobras',
    daysFromNow: 1,
    status: 'UPCOMING',
    hoursOffset: 2,
  },
  {
    publicId: 'fixture-comets-vs-falcons',
    title: 'Capital Comets vs Desert Falcons',
    homeSlug: 'capital-comets',
    awaySlug: 'desert-falcons',
    daysFromNow: 2,
    status: 'UPCOMING',
    hoursOffset: 4,
  },
  {
    publicId: 'fixture-hawks-vs-cobras',
    title: 'Harbour City Hawks vs Coastal Cobras',
    homeSlug: 'harbour-city-hawks',
    awaySlug: 'coastal-cobras',
    daysFromNow: 4,
    status: 'UPCOMING',
    hoursOffset: 1,
  },
  {
    publicId: 'fixture-dynamos-vs-nomads',
    title: 'Deccan Dynamos vs Northern Nomads',
    homeSlug: 'deccan-dynamos',
    awaySlug: 'northern-nomads',
    daysFromNow: 6,
    status: 'UPCOMING',
    hoursOffset: 3,
  },
];

export const SEED_HISTORICAL_FIXTURES: SeedFixture[] = [
  {
    publicId: 'history-comets-vs-hawks',
    title: 'Capital Comets vs Harbour City Hawks',
    homeSlug: 'capital-comets',
    awaySlug: 'harbour-city-hawks',
    daysFromNow: -3,
    status: 'COMPLETED',
  },
  {
    publicId: 'history-cobras-vs-dynamos',
    title: 'Coastal Cobras vs Deccan Dynamos',
    homeSlug: 'coastal-cobras',
    awaySlug: 'deccan-dynamos',
    daysFromNow: -5,
    status: 'COMPLETED',
  },
  {
    publicId: 'history-falcons-vs-nomads',
    title: 'Desert Falcons vs Northern Nomads',
    homeSlug: 'desert-falcons',
    awaySlug: 'northern-nomads',
    daysFromNow: -8,
    status: 'COMPLETED',
  },
];
