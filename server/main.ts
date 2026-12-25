import { createApp } from './app.js'
import { db, env, log, production } from './config.js'
const { server, io } = createApp()
server.listen(env.PORT, production || process.env.CONTAINER ? '0.0.0.0' : '127.0.0.1', () =>
  log.info({ port: env.PORT }, 'DevTrack listening'),
)
function stop() {
  io.close(() => {
    void db.$disconnect()
  })
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
