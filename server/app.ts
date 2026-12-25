import { createServer } from 'node:http'
import path from 'node:path'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { db, env, production, check, log } from './config.js'
import { errors } from './middleware.js'
import { router } from './routes.js'
import { live } from './services/live.js'
export function createApp() {
  const app = express()
  if (production) app.set('trust proxy', 1)
  app.use(
    helmet({
      strictTransportSecurity: production ? undefined : false,
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: production ? [] : null } },
    }),
  )
  app.use(cors({ origin: env.APP_ORIGIN, credentials: true }))
  app.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ ok: true, commit: env.RENDER_GIT_COMMIT })
  })
  app.get('/ready', async (_req, res) => {
    await db.$queryRaw`SELECT 1`
    res.json({ ok: true })
  })
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 450,
      message: { message: 'Rate limit reached. Please wait one minute.' },
    }),
    (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store')
      res.on('finish', () => log.info({ method: req.method, path: req.path, status: res.statusCode }))
      if (!['GET', 'HEAD'].includes(req.method))
        check(
          req.get('origin') === env.APP_ORIGIN && req.get('x-devtrack') === '1',
          403,
          'Invalid request origin or CSRF header.',
        )
      next()
    },
    express.json({ limit: '64kb' }),
    router,
    (_req, res) => res.status(404).json({ message: 'Unknown endpoint' }),
  )
  const web = path.resolve('dist/web')
  if (production || process.env.SERVE_WEB === '1') {
    app.use(express.static(web))
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(web, 'index.html')))
  }
  app.use(errors)
  const server = createServer(app)
  const io = live(server)
  app.set('events', io)
  return { server, io }
}
