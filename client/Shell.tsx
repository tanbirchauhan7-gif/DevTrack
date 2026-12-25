import { lazy, Suspense, useState, useEffect } from 'react'
import { Link, useNavigate, useLocation, Routes, Route, Navigate } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  PanelLeft,
  Search,
  Plus,
  Bell,
  LayoutGrid,
  Inbox,
  Layers,
  FolderKanban,
  Columns3,
  Activity,
  Users,
  Settings,
  ChevronsUpDown,
  ChevronRight,
  Moon,
  Sun,
  LogOut,
  Building2,
  UserRound,
  X,
  Check,
} from 'lucide-react'
import type { Session, Space } from '../shared/model'
import { api, Workspace, type CreateOptions } from './api'
import { Loading, Failure, Brand, Avatar, ProjectMark, Modal } from './ui'
import { Projects, Team, Account, NameForm } from './Management'
import { Issues, SearchDialog } from './Issues'
import { Editor, IssueDetail } from './Detail'
import { ActivityPage, Notifications, useNotices, useLive } from './Live'
const Overview = lazy(() => import('./Overview'))
const pages = [
  ['overview', 'Overview', LayoutGrid],
  ['mine', 'My issues', Inbox],
  ['issues', 'All issues', Layers],
  ['projects', 'Projects', FolderKanban],
  ['board', 'Kanban board', Columns3],
  ['activity', 'Activity', Activity],
  ['team', 'Team members', Users],
  ['settings', 'Settings', Settings],
] as const
type Props = { me: Session; workspace: Session['workspaces'][number]; change: (id: string) => void }
export function Shell({ me, workspace, change }: Props) {
  const base = '/workspaces/' + workspace.id
  const space = useQuery({ queryKey: [base], queryFn: () => api<Space>(base) })
  const notices = useNotices(base),
    live = useLive(workspace.id)
  const [collapsed, collapse] = useState(false),
    [mobile, show] = useState(false)
  const [modal, set] = useState(''),
    [editor, edit] = useState<CreateOptions>(),
    [detail, open] = useState('')
  const [theme, toggle] = useState(document.documentElement.dataset.theme)
  const navigate = useNavigate()
  const location = useLocation()
  const current = pages.find((p) => location.pathname === '/' + p[0]) || pages[4]
  useEffect(() => {
    document.title = current[1] + ' · DevTrack'
  }, [current])
  const write = workspace.role !== 'VIEWER',
    admin = ['OWNER', 'ADMIN'].includes(workspace.role)
  const demo = me.user.email.endsWith('@demo.invalid')
  const logout = useMutation({
    mutationFn: () => api('/logout', 'POST'),
    // Discard cached workspace data without triggering a refetch with the cleared cookie.
    onSuccess: () => window.location.replace('/'),
  })
  const close = () => set('')
  const select = (id: string) => {
    navigate('/board')
    show(false)
    close()
    change(id)
  }
  const appearance = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = localStorage.theme = next
    toggle(next)
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape') show(false)
      if (document.querySelector('dialog[open]')) return
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        set('Search issues')
      }
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))
        return
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'c' && write) edit({})
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [write])
  if (space.error)
    return (
      <div className="empty">
        <Failure error={space.error} />
        <button onClick={() => space.refetch()}>Retry</button>
        <button onClick={() => logout.mutate()}>Sign out</button>
      </div>
    )
  if (!space.data) return <Loading />
  const projects = space.data.projects.filter((p) => !p.archived)
  const selected = new URLSearchParams(location.search).get('projectId')
  return (
    <Workspace.Provider value={{ ...space.data, workspace, me, base, write, admin, edit, open }}>
      <div className={'shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
        {mobile && (
          <button className="shade" aria-label="Dismiss navigation" onClick={() => show(false)} />
        )}
        <aside>
          <div className="brandrow">
            <Brand />
            <button className="icon mobile" onClick={() => show(false)} aria-label="Close navigation">
              <X />
            </button>
          </div>
          <button className="workspace" onClick={() => set('Workspaces')}>
            <Building2 />
            <b className="truncate">{workspace.name}</b>
            <ChevronsUpDown className="ml-auto" />
          </button>
          <nav>
            {pages.slice(0, 6).map(([path, name, Icon]) => (
              <Link
                key={path}
                className={current[0] === path && !selected ? 'active' : ''}
                to={'/' + path}
                onClick={() => show(false)}
              >
                <Icon />
                {name}
              </Link>
            ))}
            <div className="caption">
              Projects
              {write && (
                <button
                  className="icon"
                  aria-label="Create project"
                  onClick={() => {
                    show(false)
                    navigate('/projects?new=1')
                  }}
                >
                  <Plus />
                </button>
              )}
            </div>
            {projects.map((p) => (
              <Link
                key={p.id}
                className={selected === p.id ? 'active' : ''}
                to={'/board?projectId=' + p.id}
                onClick={() => show(false)}
              >
                <ProjectMark index={space.data.projects.indexOf(p)} />
                <span className="truncate">{p.name}</span>
              </Link>
            ))}
            {!projects.length && (
              <Link to="/projects" onClick={() => show(false)}>
                View projects
              </Link>
            )}
          </nav>
          <nav className="bottom">
            {pages.slice(6).map(([path, name, Icon]) => (
              <Link
                key={path}
                className={current[0] === path ? 'active' : ''}
                to={'/' + path}
                onClick={() => show(false)}
              >
                <Icon />
                {name}
                {path === 'settings' && me.invitations.length > 0 && <i className="dot" />}
              </Link>
            ))}
            <button onClick={appearance}>
              {theme === 'light' ? <Moon /> : <Sun />}
              {theme === 'light' ? 'Dark' : 'Light'} mode
            </button>
          </nav>
        </aside>
        <main>
          <header className="top">
            <button
              className="icon"
              aria-label="Toggle navigation"
              onClick={() =>
                window.matchMedia('(max-width: 850px)').matches ? show(!mobile) : collapse(!collapsed)
              }
            >
              <PanelLeft />
            </button>
            <div className="crumb">
              <span className="truncate">{workspace.name}</span>
              <ChevronRight />
              <b>{current[1]}</b>
            </div>
            <button
              className="search ml-auto"
              aria-label="Search issues"
              onClick={() => set('Search issues')}
            >
              <Search />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>
            {write && (
              <button
                className="primary create"
                onClick={() => edit({ projectId: selected || undefined })}
                title="Create issue (C)"
                aria-label="Create issue"
              >
                <Plus />
                <span>Create issue</span>
              </button>
            )}
            <button
              className="icon bell"
              aria-label="Notifications"
              onClick={() => set('Notifications')}
            >
              <Bell />
              {notices.data?.some((n) => !n.read) && <i className="dot" />}
            </button>
            <button className="profile" aria-label="Profile menu" onClick={() => set('My account')}>
              <Avatar user={me.user} />
            </button>
          </header>
          {!live && <div className="warning">Reconnecting to live updates…</div>}
          <div className="content">
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/overview" element={<Overview />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/activity" element={<ActivityPage />} />
                <Route path="/team" element={<Team />} />
                <Route path="/settings" element={<Account select={select} />} />
                {['mine', 'issues', 'board'].map((page) => (
                  <Route key={page} path={'/' + page} element={<Issues mode={page} />} />
                ))}
                <Route path="*" element={<Navigate to="/board" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
      {modal && (
        <Modal title={modal} close={close}>
          {modal === 'Workspaces' && (
            <div className="stack">
              {me.workspaces.map((w) => (
                <button key={w.id} onClick={() => select(w.id)}>
                  <Building2 />
                  {w.name}
                  {workspace.id === w.id && <Check />}
                </button>
              ))}
              {!demo && <NameForm path="/workspaces" label="New workspace" done={select} />}
            </div>
          )}
          {modal === 'My account' && (
            <div className="stack">
              <b>{me.user.name}</b>
              <small>
                {demo ? 'Temporary demo · Your changes are private to this session.' : me.user.email}
              </small>
              <button
                onClick={() => {
                  close()
                  navigate('/settings')
                }}
              >
                <UserRound />
                Profile settings
              </button>
              <button onClick={appearance}>{theme === 'dark' ? <Sun /> : <Moon />}Switch theme</button>
              <button onClick={() => logout.mutate()}>
                <LogOut />
                Sign out
              </button>
              <Failure error={logout.error} />
            </div>
          )}
          {modal === 'Search issues' && <SearchDialog close={close} />}
          {modal === 'Notifications' && <Notifications />}
        </Modal>
      )}
      {detail && <IssueDetail id={detail} close={() => open('')} />}
      {editor && <Editor options={editor} close={() => edit(undefined)} />}
    </Workspace.Provider>
  )
}
