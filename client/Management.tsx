import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Archive, ArchiveRestore, Pencil, CalendarDays } from 'lucide-react'
import { roles, type Project } from '../shared/model'
import { useSpace, useSave, useDebounce } from './api'
import { Avatar, Failure, Modal, ProjectMark, Submit, date } from './ui'
export function NameForm({
  path,
  label,
  value,
  done,
}: {
  path: string
  label: string
  value?: string
  done?: (id: string) => void
}) {
  const save = useSave<{ id: string }>((r) => done?.(r.id))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate({
          path,
          method: value ? 'PATCH' : 'POST',
          body: Object.fromEntries(new FormData(e.currentTarget)),
        })
      }}
    >
      <label>
        {label}
        <input name="name" defaultValue={value} required minLength={2} maxLength={70} />
      </label>
      <Failure error={save.error} />
      <Submit saving={save.isPending}>{value ? 'Save changes' : 'Create workspace'}</Submit>
    </form>
  )
}
export function Account({ select }: { select: (id: string) => void }) {
  const { me, workspace, admin, base } = useSpace()
  const save = useSave<{ id: string }>((r) => select(r.id))
  return (
    <div className="page narrow">
      <h1>Settings</h1>
      <p>
        {me.user.email.endsWith('@demo.invalid') ? 'Temporary demo account' : me.user.email} ·{' '}
        {roles[workspace.role]}
      </p>
      <NameForm path="/me" label="Display name" value={me.user.name} />
      {admin && <NameForm path={base} label="Workspace name" value={workspace.name} />}
      <h2>Workspace invitations</h2>
      {me.invitations.map((i) => (
        <button
          className="outline-btn"
          key={i.id}
          onClick={() => save.mutate({ path: '/invitations/' + i.id + '/accept' })}
        >
          Join {i.workspace.name}
        </button>
      ))}
      {!me.invitations.length && <small>No pending invitations</small>}
      <Failure error={save.error} />
    </div>
  )
}
export function ProjectForm({ project, done }: { project?: Project; done: (p: Project) => void }) {
  const { base } = useSpace(),
    save = useSave<Project>(done)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        save.mutate({
          path: base + '/projects' + (project ? '/' + project.id : ''),
          method: project ? 'PATCH' : 'POST',
          body: { ...data, deadline: data.deadline || null },
        })
      }}
    >
      <label>
        Project name
        <input
          name="name"
          defaultValue={project?.name}
          required
          minLength={2}
          maxLength={70}
          autoFocus
        />
      </label>
      <label>
        Description
        <textarea name="description" defaultValue={project?.description} maxLength={2000} />
      </label>
      <label>
        Deadline
        <input type="date" name="deadline" defaultValue={project?.deadline?.slice(0, 10)} />
      </label>
      <Failure error={save.error} />
      <Submit saving={save.isPending}>{project ? 'Save changes' : 'Create project'}</Submit>
    </form>
  )
}
export function Progress({ project: p }: { project: Project }) {
  const percent = p.total ? Math.round((100 * p.done) / p.total) : 0
  return (
    <span className="progress">
      <meter min={0} max={100} value={percent} />
      {percent}%
    </span>
  )
}
export function Projects() {
  const { projects, write, admin, base } = useSpace()
  const [params, set] = useSearchParams(),
    [q, search] = useState(''),
    [archived, toggle] = useState(false)
  const term = useDebounce(q)
  const items = projects.filter(
    (p) =>
      p.archived === archived &&
      (p.name + ' ' + p.description).toLowerCase().includes(term.toLowerCase()),
  )
  const save = useSave()
  return (
    <div className="page">
      <div className="title">
        <h1>Projects</h1>
        {write && (
          <button className="primary" onClick={() => set({ new: '1' })}>
            <Plus />
            New project
          </button>
        )}
      </div>
      <div className="tools">
        <input placeholder="Search projects" value={q} onChange={(e) => search(e.target.value)} />
        <select aria-label="Project status" onChange={(e) => toggle(e.target.value === 'archived')}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
      </div>
      <Failure error={save.error} />
      {items.map((p) => (
        <div className="record" key={p.id}>
          <ProjectMark index={projects.indexOf(p)} />
          <Link className="grow min-w-0" to={'/board?projectId=' + p.id}>
            <b>{p.name}</b>
            <p>{p.description}</p>
          </Link>
          <small>
            <CalendarDays />
            {date(p.deadline)}
          </small>
          <Progress project={p} />
          {admin && (
            <>
              <button aria-label={'Edit ' + p.name} onClick={() => set({ edit: p.id })}>
                <Pencil />
              </button>
              <button
                title={archived ? 'Restore' : 'Archive'}
                disabled={save.isPending}
                onClick={() =>
                  save.mutate({
                    path: base + '/projects/' + p.id,
                    method: 'PATCH',
                    body: { archived: !archived },
                  })
                }
              >
                {archived ? <ArchiveRestore /> : <Archive />}
              </button>
            </>
          )}
        </div>
      ))}
      {!items.length && <div className="empty">No matching projects</div>}
      {(params.has('new') || params.has('edit')) && write && (
        <Modal title={params.has('edit') ? 'Edit project' : 'New project'} close={() => set({})}>
          <ProjectForm
            project={projects.find((p) => p.id === params.get('edit'))}
            done={() => {
              toggle(false)
              search('')
              set({})
            }}
          />
        </Modal>
      )}
    </div>
  )
}
export function Team() {
  const { members, invitations, base, workspace, admin } = useSpace()
  const options = Object.entries(roles)
    .filter(([r]) => r !== 'OWNER' && (r !== 'ADMIN' || workspace.role === 'OWNER'))
    .map(([r, name]) => (
      <option key={r} value={r}>
        {name}
      </option>
    ))
  const save = useSave()
  return (
    <div className="page">
      <h1>Team members</h1>
      {admin && (
        <>
          <form
            className="invite"
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate({
                path: base + '/invitations',
                body: Object.fromEntries(new FormData(e.currentTarget)),
              })
            }}
          >
            <input type="email" name="email" placeholder="Registered email" required />
            <select name="role" aria-label="Invite role" defaultValue="MEMBER">
              {options}
            </select>
            <Submit saving={save.isPending}>Invite</Submit>
          </form>
          <p>Members accept invitations in Settings within seven days.</p>
        </>
      )}
      <Failure error={save.error} />
      {members.map(({ user, role }) => (
        <div key={user.id} className="record">
          <Avatar user={user} />
          <div className="grow">
            <b>{user.name}</b>
            <p>{user.email.endsWith('@demo.invalid') ? 'Demo member' : user.email}</p>
          </div>
          {admin && role !== 'OWNER' && (role !== 'ADMIN' || workspace.role === 'OWNER') ? (
            <select
              aria-label={'Role for ' + user.name}
              disabled={save.isPending}
              value={role}
              onChange={(e) =>
                save.mutate({
                  path: base + '/members/' + user.id,
                  method: 'PATCH',
                  body: { role: e.target.value },
                })
              }
            >
              {options}
            </select>
          ) : (
            roles[role]
          )}
        </div>
      ))}
      {invitations.map((i) => (
        <div className="record" key={i.id}>
          {i.email} · {roles[i.role]} · Pending
          <button
            className="ml-auto"
            onClick={() => save.mutate({ path: base + '/invitations/' + i.id, method: 'DELETE' })}
          >
            Revoke
          </button>
        </div>
      ))}
    </div>
  )
}
