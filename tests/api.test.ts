import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { io as connect } from 'socket.io-client'
import { createApp } from '../server/app.js'
import { db, env, production } from '../server/config.js'
import { demo } from '../shared/model.js'
test('workspace API with real PostgreSQL and authenticated sockets', async (t) => {
  assert.equal(production, false)
  const { server, io } = createApp()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  assert(addr && typeof addr !== 'string')
  const url = 'http://127.0.0.1:' + addr.port
  const namespace = randomUUID()
  const email = (id: string) => id + namespace + '@example.com'
  const credentials = { email: email('owner'), password: randomUUID() }
  const spaces: string[] = []
  const users: string[] = []
  t.after(async () => {
    await io.close()
    // Clean only this run's records, identified by the IDs returned at registration.
    await db.$transaction(async (tx) => {
      const where = { workspaceId: { in: spaces } }
      await tx.issue.deleteMany({ where })
      await tx.activity.deleteMany({ where })
      await tx.notification.deleteMany({ where })
      await tx.project.deleteMany({ where })
      await tx.label.deleteMany({ where })
      await tx.workspace.deleteMany({ where: { id: { in: spaces } } })
      await tx.user.deleteMany({ where: { id: { in: users } } })
    })
    await db.$disconnect()
  })
  await t.test('health reports only process status and the optional deployment revision', async () => {
    const response = await fetch(url + '/health')
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const expected = env.RENDER_GIT_COMMIT ? { ok: true, commit: env.RENDER_GIT_COMMIT } : { ok: true }
    assert.deepEqual(await response.json(), expected)
  })
  function client() {
    let cookie = ''
    async function call(
      path: string,
      method = 'GET',
      body?: unknown,
      status = 200,
      origin = env.APP_ORIGIN,
    ) {
      const res = await fetch(url + '/api' + path, {
        method,
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          'X-DevTrack': '1',
          Cookie: cookie,
        },
        body: JSON.stringify(body),
      })
      const value = await res.json()
      assert.equal(res.status, status, method + ' ' + path + ' ' + (value.message || ''))
      const header = res.headers.get('set-cookie')
      if (header) {
        assert.match(header, /HttpOnly/)
        assert.match(header, /SameSite=Lax/)
        cookie = header.split(';')[0]
      }
      return value
    }
    const socket = (workspaceId: string) =>
      connect(url, {
        auth: { workspaceId },
        transports: ['websocket'],
        extraHeaders: { Cookie: cookie, Origin: env.APP_ORIGIN },
        forceNew: true,
        reconnection: false,
        timeout: 3000,
      })
    return { call, socket }
  }
  const owner = client(),
    guest = client()
  const request = owner.call
  await t.test('validates input, CSRF, registration, password login and logout', async () => {
    await request('/register', 'POST', {}, 400)
    await request('/register', 'POST', credentials, 403, 'https://other.invalid')
    await request('/register', 'POST', { ...credentials, name: 'Test Owner' })
    const me = await request('/me')
    users.push(me.user.id)
    spaces.push(me.workspaces[0].id)
    assert.ok(!JSON.stringify(me).includes('password'))
    const saved = await db.user.findUniqueOrThrow({ where: { id: me.user.id } })
    assert.match(saved.passwordHash, /^\$2/)
    await request('/logout', 'POST')
    await request('/workspaces/' + spaces[0], 'GET', undefined, 401)
    await request('/login', 'POST', { ...credentials, password: randomUUID() }, 401)
    await request('/login', 'POST', credentials)
    assert.equal((await request('/me')).user.id, me.user.id)
  })
  const base = '/workspaces/' + spaces[0]
  const project = await request(base + '/projects', 'POST', { name: 'Test launch' })
  await guest.call('/register', 'POST', {
    name: 'Second member',
    email: email('guest'),
    password: randomUUID(),
  })
  const other = await guest.call('/me')
  users.push(other.user.id)
  spaces.push(other.workspaces[0].id)
  await t.test(
    'denies foreign workspace reads, writes, project references and socket joins',
    async () => {
      await guest.call(base, 'GET', undefined, 403)
      await guest.call(base + '/issues', 'POST', {}, 403)
      await guest.call(
        '/workspaces/' + spaces[1] + '/issues',
        'POST',
        { projectId: project.id, title: 'Foreign' },
        400,
      )
      const denied = guest.socket(spaces[0])
      const error = await new Promise<Error>((resolve) => denied.once('connect_error', resolve))
      assert.match(error.message, /Unauthorized/)
      denied.close()
    },
  )
  await t.test('viewer reads only, member writes, owner controls admin grants', async () => {
    const invite = await request(base + '/invitations', 'POST', {
      email: other.user.email,
      role: 'VIEWER',
    })
    await guest.call('/invitations/' + invite.id + '/accept', 'POST')
    await guest.call(base)
    await guest.call(base + '/projects', 'POST', { name: 'Denied' }, 403)
    await guest.call(base + '/issues', 'POST', {}, 403)
    await request(base + '/members/' + other.user.id, 'PATCH', { role: 'MEMBER' })
    await guest.call(base + '/members/' + users[0], 'PATCH', { role: 'VIEWER' }, 403)
    await guest.call(base + '/invitations', 'POST', {}, 403)
    await request(base + '/members/' + users[0], 'PATCH', { role: 'VIEWER' }, 403)
  })
  const issues = base + '/issues'
  const label = (await request(base)).labels[0]
  const first = await request(issues, 'POST', {
    projectId: project.id,
    title: 'Data model',
    priority: 'HIGH',
    labels: [label.id],
    due: '2020-01-01',
    assigneeId: other.user.id,
  })
  const second = await guest.call(issues, 'POST', { projectId: project.id, title: 'REST integration' })
  const a = issues + '/' + first.id,
    b = issues + '/' + second.id
  await t.test('CRUD, readable IDs, combined search and filters', async () => {
    assert.equal(first.key, 'DEV-101')
    const result = await request(
      issues +
        '?q=data&status=BACKLOG&priority=HIGH&due=overdue&labelId=' +
        label.id +
        '&assigneeId=' +
        other.user.id,
    )
    assert.equal(result.total, 1)
    assert.equal((await request(issues + '?q=dev-102')).items[0].id, second.id)
    assert.equal((await request(issues + '?priority=URGENT')).total, 0)
    await request(a, 'PATCH', { title: 'Database migration' })
    assert.equal((await request(a)).title, 'Database migration')
    await guest.call('/workspaces/' + spaces[1] + '/issues/' + first.id, 'GET', undefined, 404)
  })
  await t.test(
    'serializes competing graph mutations, rejects cycles and counts blocked issues',
    async () => {
      const add = async (path: string, blockerId: string) => {
        try {
          await request(path + '/dependencies', 'POST', { blockerId })
          return true
        } catch (e) {
          assert.match(String(e), /Circular dependency/)
          return false
        }
      }
      const result = await Promise.all([add(a, second.id), add(b, first.id)])
      assert.equal(result.filter(Boolean).length, 1)
      assert.equal((await request(base + '/overview')).counts.blocked, 1)
      const order = await request(base + '/order')
      assert.equal(order[0].id, result[0] ? second.id : first.id)
      await request(a + '/dependencies', 'POST', { blockerId: first.id }, 409)
      await request((result[0] ? a : b) + '/dependencies/' + order[0].id, 'DELETE')
    },
  )
  await t.test(
    'emits after commit and persists comments, assignment notices and read state',
    async () => {
      const socket = guest.socket(spaces[0])
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve)
        socket.once('connect_error', reject)
      })
      const event = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Socket timeout')), 5000)
        socket.once('changed', () => {
          clearTimeout(timer)
          resolve()
        })
      })
      await request(a + '/comments', 'POST', { body: 'Ready for review' })
      await event
      assert.equal((await guest.call(a)).comments.length, 1)
      socket.close()
      const notices = base + '/notifications'
      assert.equal((await guest.call(notices)).length, 2)
      await guest.call(notices + '/all', 'PATCH')
      assert.ok((await guest.call(notices)).every((n: { read: boolean }) => n.read))
    },
  )
  await t.test('reorders, changes status, computes dashboard counts and cascades deletion', async () => {
    await request(b + '/move', 'PATCH', { status: 'BACKLOG', beforeId: first.id })
    assert.equal((await request(issues + '?board=1')).items[0].id, second.id)
    await request(b + '/move', 'PATCH', { status: 'DONE', beforeId: null })
    assert.equal((await request(b)).status, 'DONE')
    const stats = await request(base + '/overview')
    assert.deepEqual(stats.counts, { open: 1, completed: 1, overdue: 1, blocked: 0, mine: 0 })
    assert.equal(stats.trend.at(-1).completed, 1)
    await request(a, 'DELETE')
    await request(a, 'GET', undefined, 404)
    assert.equal(await db.comment.count({ where: { issueId: first.id } }), 0)
  })
  await t.test('demo sessions have separate records and no administrative access', async () => {
    for (const c of [owner, guest]) {
      await c.call('/login', 'POST', demo)
      const me = await c.call('/me')
      const wid = me.workspaces[0].id
      assert.ok(!spaces.includes(wid) && wid !== 'demo-template')
      spaces.push(wid)
      const data = await c.call('/workspaces/' + wid)
      users.push(...data.members.map((m: { userId: string }) => m.userId))
      assert.equal(data.projects.length, 4)
      await c.call('/workspaces/' + wid + '/invitations', 'POST', {}, 403)
      await c.call('/workspaces', 'POST', { name: 'Other' }, 403)
    }
  })
})
