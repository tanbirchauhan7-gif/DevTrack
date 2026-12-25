import { test } from 'node:test'
import assert from 'node:assert/strict'
import { executionOrder, adjacency, blocked } from '../server/services/graph.js'
function sort(ids: string, edges: string[]) {
  return executionOrder(
    adjacency(
      [...ids],
      edges.map(([blockerId, issueId]) => ({ blockerId, issueId })),
    ),
  )
}
test('empty', () => assert.deepEqual(sort('', []), []))
test('single', () => assert.deepEqual(sort('a', []), ['a']))
test('disconnected components', () =>
  assert.deepEqual(new Set(sort('abcd', ['ab', 'cd'])), new Set('abcd')))
test('valid chain', () => assert.deepEqual(sort('abcd', ['ab', 'bc', 'cd']), [...'abcd']))
test('cycles including self edges', () => {
  assert.equal(sort('a', ['aa']), null)
  assert.equal(sort('abcd', ['bc', 'cd', 'db']), null)
})
test('multiple prerequisites with a shared root', () => {
  const result = sort('abcd', ['ab', 'ac', 'bd', 'cd'])!
  assert.equal(result[0], 'a')
  assert.equal(result[3], 'd')
})
test('only incomplete prerequisites block open work', () => {
  const prerequisites = [{ blocker: { status: 'DONE' } }, { blocker: { status: 'TODO' } }]
  assert.ok(blocked({ status: 'TODO', prerequisites }))
  assert.ok(!blocked({ status: 'DONE', prerequisites }))
  assert.ok(!blocked({ status: 'TODO', prerequisites: prerequisites.slice(0, 1) }))
})
