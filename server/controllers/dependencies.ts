import { z } from 'zod'
import { check } from '../config.js'
import type { Context } from '../middleware.js'
import { adjacency, executionOrder, type Edge } from '../services/graph.js'
import { reference } from './issues.js'
async function analyze({ tx, wid }: Context, candidate?: Edge) {
  const where = { workspaceId: wid }
  const issues = await tx.issue.findMany({ where, select: reference, orderBy: { createdAt: 'desc' } })
  const lookup = new Map(issues.map((i) => [i.id, i]))
  const edges: Edge[] = await tx.dependency.findMany({ where })
  if (candidate) {
    check(lookup.has(candidate.issueId) && lookup.has(candidate.blockerId))
    edges.push(candidate)
  }
  const sorted = executionOrder(adjacency([...lookup.keys()], edges))
  check(
    sorted,
    409,
    'Circular dependency. This issue would depend on itself through the selected prerequisite. Remove a link in that chain first.',
  )
  return sorted.map((id) => lookup.get(id)!)
}
export const order = (ctx: Context) => analyze(ctx)
export async function dependency(ctx: Context) {
  const { tx, wid, req, record } = ctx
  const remove = req.method === 'DELETE'
  const blockerId = z
    .string()
    .min(1)
    .max(80)
    .parse(remove ? req.params.blocker : req.body?.blockerId)
  const issueId = String(req.params.id)
  const edge = { issueId, blockerId }
  const items = await analyze(ctx, remove ? undefined : edge)
  const issue = items.find((i) => i.id === issueId),
    blocker = items.find((i) => i.id === blockerId)
  check(issue && blocker)
  if (remove) await tx.dependency.delete({ where: { issueId_blockerId: edge, workspaceId: wid } })
  else await tx.dependency.create({ data: { ...edge, workspaceId: wid } })
  await record(
    (remove ? 'removed prerequisite ' : 'added prerequisite ') +
      blocker.key +
      ' · ' +
      issue.key +
      ' ' +
      issue.title,
    issueId,
  )
}
