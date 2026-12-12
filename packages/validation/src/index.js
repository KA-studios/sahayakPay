import { z } from 'zod';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES, TRANSACTION_TYPES, VOICE_INTENTS } from '@sahayakpay/contracts';

/**
 * Monetary amounts in JSON are decimal strings of non-negative integer paise.
 */
export const paiseStringSchema = z
  .string()
  .regex(/^\d+$/, 'Amount must be a non-negative integer string in paise')
  .refine((val) => BigInt(val) <= BigInt('9007199254740991'), 'Amount exceeds safe limit');

export const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(12).max(128),
  fullName: z.string().trim().min(1).max(120),
  preferredLanguage: z.nativeEnum(SUPPORTED_LANGUAGES).default(SUPPORTED_LANGUAGES.HI_IN),
  adaptiveMode: z.nativeEnum(ADAPTIVE_MODES).default(ADAPTIVE_MODES.STANDARD),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(16).optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(120).optional(),
  preferredLanguage: z.nativeEnum(SUPPORTED_LANGUAGES).optional(),
  adaptiveMode: z.nativeEnum(ADAPTIVE_MODES).optional(),
});

export const pushTokenSchema = z.object({
  platform: z.enum(['ANDROID', 'IOS', 'WEB']),
  pushToken: z.string().min(1).max(512),
});

export const createFinancialAccountSchema = z.object({
  accountType: z.enum(['CASH', 'BANK', 'EXTERNAL_WALLET', 'OTHER']),
  displayName: z.string().min(1).max(120),
});

export const createCategorySchema = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(['INCOME', 'EXPENSE']),
});

export const createTransactionSchema = z.object({
  type: z.nativeEnum(TRANSACTION_TYPES),
  amountPaise: paiseStringSchema,
  currency: z.literal('INR').default('INR'),
  sourceAccountId: z.string().uuid().optional(),
  destinationAccountId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  merchantName: z.string().max(120).optional(),
  note: z.string().max(500).optional(),
  baseVersion: z.number().int().positive().optional(),
});

export const reverseTransactionSchema = z.object({
  reason: z.string().min(3).max(250),
});

export const createBudgetSchema = z.object({
  categoryId: z.string().uuid().optional(),
  periodType: z.enum(['WEEKLY', 'MONTHLY', 'CUSTOM']),
  limitPaise: paiseStringSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export const createSavingsGoalSchema = z.object({
  name: z.string().min(1).max(120),
  targetPaise: paiseStringSchema,
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const contributeGoalSchema = z.object({
  amountPaise: paiseStringSchema,
});

export const createEnvelopeSchema = z.object({
  name: z.string().min(1).max(120),
  envelopeType: z.string().min(1).max(32),
  allocationBps: z.number().int().min(0).max(10000),
  isProtected: z.boolean().default(false),
});

export const createObligationSchema = z.object({
  title: z.string().min(1).max(120),
  amountPaise: paiseStringSchema,
  cadence: z.enum(['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY']),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  autoReserve: z.boolean().default(true),
});

export const createVoiceSessionSchema = z.object({
  language: z.nativeEnum(SUPPORTED_LANGUAGES).default(SUPPORTED_LANGUAGES.HI_IN),
  adaptiveMode: z.nativeEnum(ADAPTIVE_MODES).default(ADAPTIVE_MODES.STANDARD),
});

export const extractVoiceIntentSchema = z.object({
  transcript: z.string().min(1).max(2000),
});

export const transcribeVoiceSchema = z.object({
  audioBase64: z.string().min(1).max(1_000_000),
  mimeType: z.string().regex(/^audio\/[A-Za-z0-9.+-]+$/),
  language: z.nativeEnum(SUPPORTED_LANGUAGES).default(SUPPORTED_LANGUAGES.HI_IN),
});

export const patchVoiceIntentSchema = z.object({
  intentType: z.nativeEnum(VOICE_INTENTS).optional(),
  amountPaise: paiseStringSchema.optional(),
  categoryId: z.string().uuid().optional(),
  merchantName: z.string().max(120).optional(),
  note: z.string().max(500).optional(),
});

export const evaluateRiskSchema = z.object({
  amountPaise: paiseStringSchema,
  recipientIdentifier: z.string().min(1).max(160),
  isFirstTimeRecipient: z.boolean().default(false),
  isActiveUnknownCall: z.boolean().default(false),
  usualDailySpendPaise: paiseStringSchema.default('184000'),
});

export const createTrustedContactSchema = z.object({
  displayName: z.string().min(1).max(120),
  relationship: z.string().max(64).optional(),
  phoneOrEmail: z.string().min(3).max(120),
});

export const guardianDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});

export const simulateAffordabilitySchema = z.object({
  principalPaise: paiseStringSchema,
  repaymentRateBps: z.number().int().min(100).max(5000).default(500),
  annualInterestRatePercent: z.number().min(0).max(60).default(12),
  optionalFeesPaise: paiseStringSchema.default('0'),
  avgDailyNetPaise: paiseStringSchema.default('142000'),
});

export const updateConsentSchema = z.object({
  consentType: z.enum([
    'FINANCIAL_DATA_ACCESS',
    'AI_PROCESSING',
    'VOICE_RETENTION',
    'TRUSTED_CONTACT_SHARING',
    'CREDIT_PROFILE_SHARING',
    'MARKETING',
  ]),
  granted: z.boolean(),
  purpose: z.string().max(300).optional(),
});

export const syncPushSchema = z.object({
  mutations: z.array(
    z.object({
      entity: z.enum(['budgets', 'savings_goals', 'recurring_obligations']),
      id: z.string().uuid(),
      baseVersion: z.number().int().positive(),
      patch: z.record(z.any()),
    })
  ),
});
