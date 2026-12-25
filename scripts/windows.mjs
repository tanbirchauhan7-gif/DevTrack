import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, writeFileSync, unlinkSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
const action = process.argv[2] || 'start'
const pg = '.local/pg/native/bin/pg_ctl.exe'
const local = existsSync(pg) && existsSync('.local/data/PG_VERSION')
const state = '.local/running',
  stop = '.local/stop'
const options = { windowsHide: true, stdio: 'inherit' }
function database(...args) {
  execFileSync(pg, ['-D', '.local/data', ...args], options)
}
function dbRunning() {
  if (!local) return false
  try {
    execFileSync(pg, ['-D', '.local/data', 'status'], { stdio: 'ignore', windowsHide: true })
    return true
  } catch {
    return false
  }
}
function npm(command) {
  execFileSync('cmd.exe', ['/d', '/c', 'npm.cmd', ...command.split(' ')], options)
}
async function ready() {
  try {
    return (
      (await fetch('http://127.0.0.1:5000/ready', { signal: AbortSignal.timeout(1300) })).ok &&
      (await fetch('http://localhost:5173')).ok
    )
  } catch {
    return false
  }
}
if (action === 'serve') {
  const { createServer } = await import('vite')
  const { createApp } = await import('../server/app.ts')
  const { db } = await import('../server/config.ts')
  const web = await createServer()
  const { server, io } = createApp()
  await web.listen()
  server.listen(5000, '127.0.0.1')
  writeFileSync(state, String(process.pid))
  while (!existsSync(stop)) await wait(400)
  await web.close()
  await io.close()
  await db.$disconnect()
  unlinkSync(state)
  process.exit(0)
}
if (!['start', 'stop', 'status', 'restart'].includes(action))
  throw Error('Expected start, stop, status or restart')
if (action === 'status') {
  console.log((await ready()) ? 'DevTrack ready' : 'DevTrack offline')
  process.exit()
}
if (action !== 'start') {
  if (existsSync(state)) {
    writeFileSync(stop, '')
    for (let i = 0; i < 35 && existsSync(state); i++) await wait(300)
    if (existsSync(state) && (await ready())) throw Error('Server still running. See .local/windows.log')
  }
  if (dbRunning()) database('stop', '-m', 'fast', '-w')
  if (action === 'stop') process.exit()
}
if (await ready()) {
  console.log('Already running at http://localhost:5173')
  process.exit()
}
if (!existsSync('.env')) throw Error('Configure .env as described in README.md first')
mkdirSync('.local', { recursive: true })
if (local && !dbRunning())
  database('start', '-o', '-p 55438 -h 127.0.0.1', '-l', '.local/postgres.log', '-w')
if (!existsSync('node_modules/.bin/prisma.cmd')) npm('ci')
npm('run migrate')
npm('run seed')
if (existsSync(stop)) unlinkSync(stop)
const out = openSync('.local/windows.log', 'a')
const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/windows.mjs', 'serve'], {
  detached: true,
  windowsHide: true,
  stdio: ['ignore', out, out],
})
child.unref()
for (let i = 0; i < 45; i++) {
  if (await ready()) {
    console.log('DevTrack ready at http://localhost:5173')
    process.exit()
  }
  if (child.exitCode !== null) break
  await wait(700)
}
throw Error('Startup failed. See .local/windows.log')
