import { z } from 'zod'
import { roles, demo } from '../../shared/model.js'
import { check, person } from '../config.js'
import { type Context } from '../middleware.js'
import { name, email } from './auth.js'
export const date = z.iso
  .date()
  .transform((v) => new Date(v))
  .nullable()
const projectInput = z.object({
  name,
  description: z.string().trim().max(2000).default(''),
  deadline: date.optional(),
})
export async function space({ tx, wid, role }: Context) {
  const where = { workspaceId: wid }
  const members = await tx.membership.findMany({
    where,
    include: { user: { select: person } },
    orderBy: { role: 'asc' },
  })
  const labels = await tx.label.findMany({ where, orderBy: { name: 'asc' } })
  const projects = await tx.project.findMany({
    where,
    orderBy: { name: 'asc' },
    include: { _count: { select: { issues: true } } },
  })
  const completed = await tx.issue.groupBy({
    by: ['projectId'],
    where: { ...where, status: 'DONE' },
    _count: true,
  })
  const invitations =
    role === 'ADMIN' || role === 'OWNER'
      ? await tx.invitation.findMany({ where: { ...where, expiresAt: { gt: new Date() } } })
      : []
  return {
    members,
    labels,
    invitations,
    projects: projects.map((p) => ({
      ...p,
      total: p._count.issues,
      done: completed.find((c) => c.projectId === p.id)?._count || 0,
    })),
  }
}
export async function rename({ tx, wid, req, record }: Context) {
  const data = z.object({ name }).parse(req.body)
  await record('renamed the workspace to ' + data.name)
  return tx.workspace.update({ where: { id: wid }, data })
}
export async function project({ tx, wid, req, record }: Context) {
  if (req.method === 'POST') {
    const data = projectInput.parse(req.body)
    await record('created project ' + data.name)
    return tx.project.create({ data: { ...data, workspaceId: wid } })
  }
  const data = projectInput.extend({ archived: z.boolean() }).partial().parse(req.body)
  const result = await tx.project.update({
    where: { id: String(req.params.id), workspaceId: wid },
    data,
  })
  await record(
    (data.archived === undefined ? 'edited ' : data.archived ? 'archived ' : 'restored ') + result.name,
  )
  return result
}
function assignedRole({ req, role }: Context) {
  const next = z.enum(['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']).parse(req.body?.role)
  check(
    next !== 'OWNER' && (role === 'OWNER' || next !== 'ADMIN'),
    403,
    'Only owners can grant admin access. Ownership is fixed.',
  )
  return next
}
export async function invite(ctx: Context) {
  const { tx, wid, req, record } = ctx
  const address = email.parse(req.body?.email)
  const role = assignedRole(ctx)
  const user = await tx.user.findUnique({ where: { email: address } })
  check(
    user && user.email !== demo.email && !user.email.endsWith('@demo.invalid'),
    400,
    'Invite an existing DevTrack account.',
  )
  check(
    !(await tx.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: wid, userId: user.id } },
    })),
    409,
    'Already a member.',
  )
  const data = { email: address, workspaceId: wid, role, expiresAt: new Date(Date.now() + 7 * 86400000) }
  await record('invited ' + user.name + ' as ' + roles[role])
  return tx.invitation.upsert({
    where: { workspaceId_email: { email: address, workspaceId: wid } },
    create: data,
    update: data,
  })
}
export async function cancelInvite({ tx, wid, req, role, record }: Context) {
  const invite = await tx.invitation.delete({ where: { id: String(req.params.id), workspaceId: wid } })
  check(role === 'OWNER' || invite.role !== 'ADMIN', 403, 'Only owners can manage admins.')
  await record('revoked an invitation')
}
export async function changeRole(ctx: Context) {
  const { tx, wid, req, role, record } = ctx
  const where = { workspaceId_userId: { workspaceId: wid, userId: String(req.params.id) } }
  const member = await tx.membership.findUniqueOrThrow({ where, include: { user: { select: person } } })
  check(
    member.role !== 'OWNER' && (member.role !== 'ADMIN' || role === 'OWNER'),
    403,
    'This role is protected.',
  )
  const next = assignedRole(ctx)
  await record('changed ' + member.user.name + ' to ' + roles[next])
  return tx.membership.update({ where, data: { role: next } })
}
