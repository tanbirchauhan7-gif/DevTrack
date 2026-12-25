import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { access, authenticate, scoped, session } from './middleware.js'
import * as auth from './controllers/auth.js'
import * as spaces from './controllers/workspaces.js'
import * as issues from './controllers/issues.js'
import * as board from './controllers/board.js'
import * as graph from './controllers/dependencies.js'
import * as overview from './controllers/overview.js'
export const router = Router()
const limit = rateLimit({
  windowMs: 15 * 60000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Try again in 15 minutes.' },
})
const writes = rateLimit({
  windowMs: 60000,
  limit: 55,
  skip: (req) => req.method === 'GET' || req.method === 'HEAD',
  message: { message: 'Too many changes. Please try again in a minute.' },
})
router.use(writes)
const registrations = rateLimit({
  windowMs: 3600000,
  limit: 8,
  message: { message: 'Registration limit reached. Try again later.' },
})
router.post('/register', registrations, limit, auth.signIn(true))
router.post('/login', limit, auth.signIn(false))
router.post('/logout', auth.logout)
router.get('/me', (req, res, next) => {
  if (!session(req.headers.cookie)) res.json({ user: null })
  else next()
})
router.use(authenticate)
router.get('/me', auth.me)
router.patch('/me', auth.editProfile)
router.post('/workspaces', auth.createWorkspace)
router.post('/invitations/:id/accept', auth.accept)
const w = Router({ mergeParams: true })
router.use('/workspaces/:wid', w)
const { all, admin, write } = access
w.get('/', scoped(all, spaces.space))
w.patch('/', scoped(admin, spaces.rename))
w.post('/projects', scoped(write, spaces.project))
w.patch('/projects/:id', scoped(admin, spaces.project))
w.post('/invitations', scoped(admin, spaces.invite))
w.delete('/invitations/:id', scoped(admin, spaces.cancelInvite))
w.patch('/members/:id', scoped(admin, spaces.changeRole))
w.get('/issues', scoped(all, issues.list))
w.post('/issues', scoped(write, issues.saveIssue))
w.get('/issues/:id', scoped(all, issues.detail))
w.patch('/issues/:id', scoped(write, issues.saveIssue))
w.delete('/issues/:id', scoped(write, issues.remove))
w.patch('/issues/:id/move', scoped(write, board.move))
w.post('/issues/:id/comments', scoped(write, board.comment))
w.post('/issues/:id/dependencies', scoped(write, graph.dependency))
w.delete('/issues/:id/dependencies/:blocker', scoped(write, graph.dependency))
w.get('/order', scoped(all, graph.order))
w.get('/overview', scoped(all, overview.overview))
w.get('/activity', scoped(all, overview.activity))
w.get('/notifications', scoped(all, overview.notices))
w.patch('/notifications/:id', scoped(all, overview.read))
