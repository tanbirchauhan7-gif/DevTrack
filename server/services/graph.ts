export type Edge = { blockerId: string; issueId: string }
// Arrows point from a prerequisite to the work it unlocks.
export function adjacency(ids: string[], edges: Edge[]) {
  const graph = new Map<string, string[]>(ids.map((id) => [id, []]))
  for (const edge of edges) graph.get(edge.blockerId)!.push(edge.issueId)
  return graph
}
// Iterative DFS avoids relying on the JavaScript stack for deep chains.
// A gray node is on the active path. A black node is fully explored.
export function executionOrder(graph: Map<string, string[]>): string[] | null {
  const color = new Map<string, 'gray' | 'black'>()
  const finished: string[] = []
  for (const start of graph.keys()) {
    if (color.has(start)) continue
    const stack = [{ id: start, next: 0 }]
    color.set(start, 'gray')
    while (stack.length) {
      const frame = stack[stack.length - 1]
      const neighbors = graph.get(frame.id)!
      if (frame.next === neighbors.length) {
        color.set(frame.id, 'black')
        finished.push(frame.id)
        stack.pop()
        continue
      }
      const child = neighbors[frame.next++]
      if (color.get(child) === 'gray') return null
      if (!color.has(child)) {
        color.set(child, 'gray')
        stack.push({ id: child, next: 0 })
      }
    }
  }
  return finished.reverse()
}
export function blocked(issue: { status: string; prerequisites: { blocker: { status: string } }[] }) {
  return issue.status !== 'DONE' && issue.prerequisites.some((p) => p.blocker.status !== 'DONE')
}
