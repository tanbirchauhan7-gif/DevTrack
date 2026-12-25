import { Prisma, Status, Priority } from '@prisma/client'
import { z } from 'zod'
import { statuses, priorities, day } from '../../shared/model.js'
import { type Context } from '../middleware.js'
import { person, check } from '../config.js'
import { date } from './workspaces.js'
const id = z.string().trim().min(1).max(80)
const fields = z
  .object({
    title: z.string().trim().min(1).max(180),
    description: z.string().max(12000).optional(),
    projectId: id,
    status: z.enum(Status).optional(),
    priority: z.enum(Priority).optional(),
    due: date.optional(),
    estimate: z.number().int().min(0).max(999).nullable().optional(),
    assigneeId: id.nullable().optional(),
    labels: z.array(id).max(20).optional(),
  })
  .strict()
export const reference = { id: true, key: true, title: true, status: true }
const include = {
  labels: { select: { labelId: true } },
  prerequisites: { select: { blocker: { select: reference } } },
  _count: { select: { comments: true } },
}
export const whereIssue = ({ wid, req }: Context) => ({ id: String(req.params.id), workspaceId: wid })
export async function detail(ctx: Context) {
  return ctx.tx.issue.findUniqueOrThrow({
    where: whereIssue(ctx),
    include: {
      ...include,
      dependents: { select: { issue: { select: reference } } },
      comments: { include: { author: { select: person } }, orderBy: { createdAt: 'asc' } },
      activities: { include: { actor: { select: person } }, orderBy: { createdAt: 'asc' } },
    },
  })
}
export async function saveIssue(ctx: Context) {
  const { tx, req, wid, uid, record } = ctx
  const previous =
    req.method === 'POST' ? null : await tx.issue.findUniqueOrThrow({ where: whereIssue(ctx) })
  const { labels, ...data } = (previous ? fields.partial() : fields).parse(req.body)
  check(Object.keys(data).length || labels, 400, 'No issue changes provided.')
  const projectId = data.projectId ?? previous!.projectId
  const project = await tx.project.findUnique({ where: { id: projectId, workspaceId: wid } })
  check(
    project && (!project.archived || previous?.projectId === projectId),
    400,
    'Choose an active project in this workspace.',
  )
  const assignee = data.assigneeId
    ? await tx.membership.findUnique({
        where: { workspaceId_userId: { workspaceId: wid, userId: data.assigneeId } },
        include: { user: { select: person } },
      })
    : null
  check(!data.assigneeId || assignee, 400, 'Choose a workspace member.')
  if (labels)
    check(
      (await tx.label.count({ where: { workspaceId: wid, id: { in: labels } } })) === labels.length,
      400,
      'Choose labels from this workspace.',
    )
  const status = data.status ?? previous?.status ?? 'BACKLOG'
  const completedAt = status === 'DONE' ? (previous?.completedAt ?? new Date()) : null
  const position =
    status !== previous?.status
      ? ((await tx.issue.aggregate({ where: { workspaceId: wid, status }, _max: { position: true } }))
          ._max.position ?? -1) + 1
      : previous.position
  const issue = previous
    ? await tx.issue.update({ where: whereIssue(ctx), data: { ...data, completedAt, position } })
    : await tx.issue.create({
        data: {
          ...data,
          title: data.title!,
          workspaceId: wid,
          projectId,
          position,
          reporterId: uid,
          completedAt,
          key:
            'DEV-' +
            (await tx.workspace.update({ where: { id: wid }, data: { counter: { increment: 1 } } }))
              .counter,
        },
      })
  if (labels) {
    await tx.issueLabel.deleteMany({ where: { issueId: issue.id } })
    await tx.issueLabel.createMany({
      data: labels.map((labelId) => ({ workspaceId: wid, issueId: issue.id, labelId })),
    })
  }
  const changes = []
  if (!previous) changes.push('created')
  else {
    if (status !== previous.status) changes.push('moved to ' + statuses[status])
    if (issue.priority !== previous.priority)
      changes.push('set priority to ' + priorities[issue.priority])
  }
  if (issue.assigneeId !== (previous?.assigneeId ?? null)) {
    changes.push(assignee ? 'assigned to ' + assignee.user.name : 'removed the assignee from')
    if (assignee && assignee.userId !== uid)
      await tx.notification.create({
        data: {
          workspaceId: wid,
          userId: assignee.userId,
          text: 'Assigned to you · ' + issue.key + ' ' + issue.title,
        },
      })
  }
  await record((changes.join(', ') || 'updated') + ' · ' + issue.key + ' ' + issue.title, issue.id)
  return issue
}
export async function remove(ctx: Context) {
  const issue = await ctx.tx.issue.delete({ where: whereIssue(ctx) })
  await ctx.record('deleted ' + issue.key + ' ' + issue.title)
}
const filters = z
  .object({
    q: z.string().max(180),
    projectId: id,
    status: z.enum(Status),
    priority: z.enum(Priority),
    assigneeId: id,
    labelId: id,
    due: z.enum(['overdue', 'today', 'week', 'none']),
    sort: z.enum(['createdAt', 'priority', 'due', 'position']),
    page: z.coerce.number().int().positive().max(100000),
    board: z.literal('1'),
  })
  .partial()
export async function list({ tx, wid, req }: Context) {
  const {
    q,
    projectId,
    status,
    priority,
    assigneeId,
    labelId,
    due,
    sort,
    page = 1,
    board,
  } = filters.parse(req.query)
  const search = { contains: q?.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const }
  const today = new Date(day())
  const where: Prisma.IssueWhereInput = {
    workspaceId: wid,
    projectId,
    project: projectId ? undefined : { archived: false },
    status,
    priority,
    assigneeId: assigneeId === 'none' ? null : assigneeId,
    labels: labelId ? { some: { labelId } } : undefined,
    OR: q ? [{ key: search }, { title: search }] : undefined,
    due:
      due === 'overdue'
        ? { lt: today }
        : due === 'today'
          ? today
          : due === 'week'
            ? { gte: today, lt: new Date(+today + 604800000) }
            : due === 'none'
              ? null
              : undefined,
    NOT: due === 'overdue' ? { status: 'DONE' } : undefined,
  }
  const orderBy: Prisma.IssueOrderByWithRelationInput =
    board || sort === 'position'
      ? { position: 'asc' }
      : sort === 'priority'
        ? { priority: 'asc' }
        : sort === 'due'
          ? { due: 'asc' }
          : { createdAt: 'desc' }
  const total = await tx.issue.count({ where })
  const items = await tx.issue.findMany({
    where,
    include,
    orderBy: [orderBy, { id: 'asc' }],
    skip: board ? 0 : (page - 1) * 30,
    take: board ? undefined : 30,
  })
  return { items, total }
}
