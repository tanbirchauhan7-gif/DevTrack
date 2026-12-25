import { z } from 'zod'
import { Status } from '@prisma/client'
import { statuses } from '../../shared/model.js'
import { check } from '../config.js'
import type { Context } from '../middleware.js'
import { whereIssue } from './issues.js'
export async function move(ctx: Context) {
  const { tx, req, wid, record } = ctx
  const { status, beforeId } = z
    .object({ status: z.enum(Status), beforeId: z.string().nullable() })
    .parse(req.body)
  const issue = await tx.issue.findUniqueOrThrow({ where: whereIssue(ctx) })
  const siblings = await tx.issue.findMany({
    where: { workspaceId: wid, status, id: { not: issue.id } },
    select: { id: true, position: true },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  })
  const index = beforeId === null ? siblings.length : siblings.findIndex((i) => i.id === beforeId)
  check(index !== -1, 409, 'The destination changed. Refresh and retry.')
  // Re-number only displaced rows. The lock prevents interleaved ordering writes.
  for (const [n, sibling] of siblings.entries()) {
    const position = n < index ? n : n + 1
    if (position !== sibling.position)
      await tx.issue.update({ where: { id: sibling.id }, data: { position } })
  }
  const completedAt = status === 'DONE' ? (issue.completedAt ?? new Date()) : null
  await record(
    (status === issue.status ? 'reordered in ' : 'moved to ') +
      statuses[status] +
      ' · ' +
      issue.key +
      ' ' +
      issue.title,
    issue.id,
  )
  return tx.issue.update({ where: { id: issue.id }, data: { position: index, status, completedAt } })
}
export async function comment(ctx: Context) {
  const { tx, wid, uid, req, record } = ctx
  const body = z.string().trim().min(1).max(3000).parse(req.body?.body)
  const issue = await tx.issue.findUniqueOrThrow({
    where: whereIssue(ctx),
    include: { comments: { select: { authorId: true } } },
  })
  const recipients = new Set([
    issue.assigneeId,
    issue.reporterId,
    ...issue.comments.map((c) => c.authorId),
  ])
  const text = 'New comment on ' + issue.key + ' ' + issue.title
  await tx.notification.createMany({
    data: Array.from(recipients).flatMap((userId) =>
      userId && userId !== uid ? [{ userId, workspaceId: wid, text }] : [],
    ),
  })
  await record('commented on · ' + issue.key + ' ' + issue.title, issue.id)
  return tx.comment.create({ data: { body, authorId: uid, issueId: issue.id } })
}
