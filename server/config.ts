import 'dotenv/config'
import { z } from 'zod'
import pino from 'pino'
import { PrismaClient } from '@prisma/client'
export const env = z
  .object({
    PORT: z.coerce.number().int().positive().max(65535).default(5000),
    RENDER_GIT_COMMIT: z
      .string()
      .regex(/^[0-9a-f]{40}$/i)
      .optional(),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
    APP_ORIGIN: z.url().refine((x) => new URL(x).origin === x),
    JWT_SECRET: z
      .string()
      .min(32)
      .refine((x) => !x.startsWith('REPLACE')),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  })
  .parse({ ...process.env, APP_ORIGIN: process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL })
export const production = env.NODE_ENV === 'production'
if (production && !env.APP_ORIGIN.startsWith('https://'))
  throw Error('HTTPS origin required in production')
export const db = new PrismaClient()
export const log = pino()
export const person = { id: true, name: true, email: true }
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export function check(value: unknown, status = 404, message = 'Record not found'): asserts value {
  if (!value) throw new HttpError(status, message)
}
