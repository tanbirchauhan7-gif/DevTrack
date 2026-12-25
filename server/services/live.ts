import { Server } from 'socket.io'
import type { Server as HttpServer } from 'node:http'
import { db, env } from '../config.js'
import { session } from '../middleware.js'
export function live(http: HttpServer) {
  const io = new Server(http, {
    allowRequest: (req, allow) => allow(null, req.headers.origin === env.APP_ORIGIN),
    maxHttpBufferSize: 16384,
  })
  io.use(async (socket, next) => {
    const auth = session(socket.request.headers.cookie)
    const workspaceId = socket.handshake.auth.workspaceId
    const deny = () => next(new Error('Unauthorized'))
    if (!auth || typeof workspaceId !== 'string') return deny()
    try {
      const member = await db.membership.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: auth.id } },
      })
      if (!member) return deny()
      socket.data.workspaceId = workspaceId
      socket.data.expires = auth.expires
      next()
    } catch {
      next(new Error('Connection unavailable'))
    }
  })
  io.on('connection', (socket) => {
    socket.join(socket.data.workspaceId)
    const expiry = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.data.expires - Date.now()),
    )
    socket.on('disconnect', () => clearTimeout(expiry))
  })
  return io
}
