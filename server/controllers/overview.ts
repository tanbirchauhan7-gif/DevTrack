import type { Context } from '../middleware.js'
import { person } from '../config.js'
import { day, statuses, type Status } from '../../shared/model.js'
import { blocked } from '../services/graph.js'
export async function overview({ tx, wid, uid }: Context) {
  const items = await tx.issue.findMany({
    where: { workspaceId: wid, project: { archived: false } },
    select: {
      status: true,
      assigneeId: true,
      due: true,
      completedAt: true,
      prerequisites: { select: { blocker: { select: { status: true } } } },
    },
  })
  const today = new Date(day())
  const open = items.filter((i) => i.status !== 'DONE')
  const counts = {
    open: open.length,
    completed: items.length - open.length,
    overdue: open.filter((i) => i.due && i.due < today).length,
    blocked: open.filter(blocked).length,
    mine: open.filter((i) => i.assigneeId === uid).length,
  }
  const distribution = (Object.keys(statuses) as Status[]).map((status) => ({
    status,
    count: items.filter((i) => i.status === status).length,
  }))
  const week = 7 * 86400000
  const trend = Array.from({ length: 8 }, (_, index) => {
    const end = +today + 86400000 - week * (7 - index)
    return {
      date: day(new Date(end - 86400000)),
      completed: items.filter(
        (i) => i.completedAt && +i.completedAt >= end - week && +i.completedAt < end,
      ).length,
    }
  })
  return { counts, distribution, trend }
}
export const activity = ({ tx, wid }: Context) =>
  tx.activity.findMany({
    where: { workspaceId: wid },
    include: { actor: { select: person } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
export const notices = ({ tx, wid, uid }: Context) =>
  tx.notification.findMany({
    where: { workspaceId: wid, userId: uid },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
export const read = ({ tx, wid, uid, req }: Context) =>
  tx.notification.updateMany({
    where: {
      workspaceId: wid,
      userId: uid,
      id: req.params.id === 'all' ? undefined : String(req.params.id),
    },
    data: { read: true },
  })
