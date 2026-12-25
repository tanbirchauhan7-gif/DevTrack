import type { RequestHandler } from 'express'
import { demo } from '../../shared/model.js'
import { createDemo, pruneDemos } from '../services/demo.js'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { labelDefaults } from '../../shared/model.js'
import { db, env, production, check, person } from '../config.js'
export const name = z.string().trim().min(2).max(70)
export const email = z.email().max(254).toLowerCase()
const credentials = z.object({
  email,
  password: z
    .string()
    .min(8)
    .refine((x) => Buffer.byteLength(x) <= 72, 'Maximum password length is 72 bytes'),
})
export const workspaceData = (name: string) => ({ name, labels: { create: labelDefaults } })
const cookie = {
  httpOnly: true,
  secure: production || env.APP_ORIGIN.startsWith('https:'),
  sameSite: 'lax' as const,
  path: '/',
}
export const signIn =
  (register: boolean): RequestHandler =>
  async (req, res) => {
    const data = credentials.parse(req.body)
    let id: string
    const isDemo = data.email === demo.email
    if (register) {
      check(!isDemo && !data.email.endsWith('@demo.invalid'), 400, 'Reserved email address.')
      const display = name.parse(req.body.name)
      const user = await db.user.create({
        data: {
          name: display,
          email: data.email,
          passwordHash: await bcrypt.hash(data.password, 12),
          memberships: {
            create: {
              role: 'OWNER',
              workspace: { create: workspaceData(display.split(' ')[0] + "'s workspace") },
            },
          },
        },
        select: { id: true },
      })
      id = user.id
    } else {
      const user = await db.user.findUnique({ where: { email: data.email } })
      check(
        user && (await bcrypt.compare(data.password, user.passwordHash)),
        401,
        'Incorrect email or password.',
      )
      id = isDemo ? await createDemo() : user.id
      if (isDemo) void pruneDemos().catch(() => console.error('Demo cleanup deferred'))
    }
    res
      .cookie('devtrack', jwt.sign({ sub: id }, env.JWT_SECRET, { expiresIn: isDemo ? '1d' : '7d' }), {
        ...cookie,
        maxAge: isDemo ? 86400000 : 604800000,
      })
      .json({ ok: true })
  }
export const logout: RequestHandler = (_req, res) => {
  res.clearCookie('devtrack', cookie).json({ ok: true })
}
export const me: RequestHandler = async (_req, res) => {
  const { memberships, ...user } = await db.user.findUniqueOrThrow({
    where: { id: res.locals.uid },
    select: { ...person, memberships: { include: { workspace: true } } },
  })
  const invitations = await db.invitation.findMany({
    where: { email: user.email, expiresAt: { gt: new Date() } },
    select: { id: true, workspace: { select: { name: true } } },
  })
  res.json({
    user,
    workspaces: memberships.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role })),
    invitations,
  })
}
export const editProfile: RequestHandler = async (req, res) => {
  res.json(
    await db.user.update({
      where: { id: res.locals.uid },
      data: { name: name.parse(req.body?.name) },
      select: person,
    }),
  )
}
export const createWorkspace: RequestHandler = async (req, res) => {
  check(
    !(await db.user.findUniqueOrThrow({ where: { id: res.locals.uid } })).email.endsWith(
      '@demo.invalid',
    ),
    403,
    'Create a personal account to add workspaces.',
  )
  res.json(
    await db.workspace.create({
      data: {
        ...workspaceData(name.parse(req.body?.name)),
        members: { create: { userId: res.locals.uid, role: 'OWNER' } },
      },
    }),
  )
}
export const accept: RequestHandler = async (req, res) => {
  const uid: string = res.locals.uid
  const workspaceId = await db.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: uid } })
    const invite = await tx.invitation.delete({
      where: { id: String(req.params.id), email: user.email, expiresAt: { gt: new Date() } },
    })
    const { workspaceId, role } = invite
    await tx.membership.create({ data: { workspaceId, userId: uid, role } })
    await tx.activity.create({ data: { actorId: uid, workspaceId, text: 'joined the workspace' } })
    return workspaceId
  })
  req.app.get('events')?.to(workspaceId).emit('changed')
  res.json({ id: workspaceId })
}
