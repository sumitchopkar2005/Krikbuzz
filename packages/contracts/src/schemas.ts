import { z } from 'zod';

/** Shared primitives ------------------------------------------------------ */

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, 'Enter a valid email address')
  .max(254, 'Email address is too long')
  .email('Enter a valid email address');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #0F1B2D');

export const idParamSchema = z.object({
  id: z.string().trim().min(1).max(120),
});

/** Auth -------------------------------------------------------------------- */

export const signupSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password').max(200),
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(10).max(300).optional(),
  })
  .strict();

export const logoutSchema = refreshSchema;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(200),
    newPassword: passwordSchema,
  })
  .strict();

/** Users ------------------------------------------------------------------- */

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long').optional(),
    email: emailSchema.optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.email !== undefined, {
    message: 'Provide at least one field to update',
  });

export const THEMES = ['light', 'dark', 'system'] as const;

export const updatePreferencesSchema = z
  .object({
    theme: z.enum(THEMES).optional(),
    notificationsEnabled: z.boolean().optional(),
    liveRefreshEnabled: z.boolean().optional(),
    favouriteTeamId: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .strict();

/** Matches ----------------------------------------------------------------- */

export const matchListQuerySchema = z.object({
  status: z.enum(['all', 'live', 'upcoming', 'completed', 'innings_break', 'abandoned']).default('all'),
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(60),
});

export const cycleQuerySchema = z.object({
  cycleId: z.string().trim().min(1).max(120).optional(),
});

export const ballsQuerySchema = z.object({
  since: z
    .string()
    .regex(/^\d{1,10}$/, 'since must be a non-negative integer')
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), 'since is out of range')
    .optional()
    .default('0')
    .transform((value) => (typeof value === 'number' ? value : 0)),
});

export const commentaryQuerySchema = z.object({
  cycleId: z.string().trim().min(1).max(120).optional(),
  innings: z
    .string()
    .regex(/^[12]$/, 'innings must be 1 or 2')
    .transform(Number)
    .optional(),
  filter: z.enum(['all', 'wickets', 'boundaries', 'extras']).default('all'),
  limit: z.coerce.number().int().min(1).max(200).default(40),
  beforeSeq: z
    .string()
    .regex(/^\d{1,10}$/, 'beforeSeq must be a non-negative integer')
    .transform(Number)
    .optional(),
});

export const simulateBodySchema = z
  .object({
    idempotencyKey: z.string().trim().min(8).max(100).optional(),
  })
  .strict()
  .optional()
  .default({});

/** Admin ------------------------------------------------------------------- */

export const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const TEAM_LOGO_KEYS = ['hawks', 'dynamos', 'nomads', 'cobras', 'comets', 'falcons'] as const;

export const teamBaseSchema = z.object({
  name: z.string().trim().min(2).max(60),
  shortName: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,5}$/, 'Short name must be 2-5 uppercase letters'),
  primaryColor: hexColor,
  secondaryColor: hexColor,
  description: z.string().trim().min(10).max(600),
  logoKey: z.enum(TEAM_LOGO_KEYS).default('hawks'),
  homeVenue: z.string().trim().min(2).max(120).optional(),
});

export const createTeamSchema = teamBaseSchema.strict();
export const updateTeamSchema = teamBaseSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Provide at least one field to update' });

export const playerRoleEnum = z.enum(['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER']);
export const battingStyles = ['Right-hand bat', 'Left-hand bat'] as const;

export const playerBaseSchema = z.object({
  teamId: z.string().trim().min(1).max(120),
  fullName: z.string().trim().min(2).max(80),
  role: playerRoleEnum,
  battingStyle: z.enum(battingStyles).default('Right-hand bat'),
  bowlingStyle: z.string().trim().max(80).optional(),
  jerseyNumber: z.coerce.number().int().min(1).max(99),
  imageUrl: z.string().trim().url().max(300).optional(),
});

export const createPlayerSchema = playerBaseSchema.strict();
export const updatePlayerSchema = playerBaseSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Provide at least one field to update' });
