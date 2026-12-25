import type { RequestHandler, ErrorRequestHandler, Request } from 'express'
import jwt from 'jsonwebtoken'
import { parseCookie } from 'cookie'
import { z } from 'zod'
import { Prisma, Role } from '@prisma/client'
import { check, db, env, HttpError, log } from './config.js'
export function session(cookie = '') {
  try {
    const claims = jwt.verify(parseCookie(cookie).devtrack || '', env.JWT_SECRET, {
      algorithms: ['HS256'],
    })
    if (typeof claims !== 'string' && claims.sub && claims.exp)
      return { id: claims.sub, expires: claims.exp * 1000 }
  } catch {
    return null
  }
  return null
}
export const authenticate: RequestHandler = async (req, res, next) => {
  const auth = session(req.headers.cookie)
  check(
    auth && (await db.user.findUnique({ where: { id: auth.id }, select: { id: true } })),
    401,
    'Please sign in again.',
  )
  res.locals.uid = auth.id
  next()
}
export type Context = {
  tx: Prisma.TransactionClient
  wid: string
  uid: string
  role: Role
  req: Request
  record: (text: string, issueId?: string) => Promise<unknown>
}
type Action = (ctx: Context) => Promise<unknown>
export const access = {
  all: Object.values(Role),
  write: [Role.ADMIN, Role.MEMBER, Role.OWNER],
  admin: [Role.ADMIN, Role.OWNER],
  owner: [Role.OWNER],
}
// All writers take the same workspace row lock before reading permissions or graph state.
export const scoped =
  (allowed: Role[], action: Action): RequestHandler =>
  async (req, res) => {
    const wid = String(req.params.wid),
      uid: string = res.locals.uid
    const writing = req.method !== 'GET' && req.method !== 'HEAD'
    const result = await db.$transaction(
      async (tx) => {
        if (writing) await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id=${wid} FOR UPDATE`
        const m = await tx.membership.findUnique({
          where: { workspaceId_userId: { workspaceId: wid, userId: uid } },
        })
        check(
          m && allowed.includes(m.role),
          403,
          'You do not have permission for this workspace action.',
        )
        const record = (text: string, issueId?: string) =>
          tx.activity.create({ data: { workspaceId: wid, actorId: uid, text, issueId } })
        return action({ tx, wid, uid, req, role: m.role, record })
      },
      { timeout: 15000, isolationLevel: writing ? 'ReadCommitted' : 'RepeatableRead' },
    )
    if (writing) req.app.get('events')?.to(wid).emit('changed')
    res.json(result ?? { ok: true })
  }
export const errors: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err)
  let status = 500,
    message = 'Something went wrong. Please retry.'
  if (err instanceof HttpError) {
    status = err.status
    message = err.message
  } else if (err instanceof z.ZodError) {
    status = 400
    const first = err.issues[0]
    message = [first.path.join('.'), first.message].filter(Boolean).join(' – ')
  } else if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2003', 'P2025'].includes(err.code)
  ) {
    status = err.code === 'P2025' ? 404 : 409
    message =
      status === 404 ? 'Record not found' : 'A record already exists or a related record is unavailable.'
  } else if (err.status === 400 || err.status === 413) {
    status = err.status
    message = 'Invalid or oversized request.'
  } else log.error({ type: err.name, code: err.code, path: req.path }, 'Request failed')
  res.status(status).json({ message })
}
