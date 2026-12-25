import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Trash2, ArrowRight, X, CornerDownRight } from 'lucide-react'
import { statuses, priorities, type Detail, type Issue, type Ref } from '../shared/model'
import { useSpace, useSave, api, type CreateOptions } from './api'
import { ProjectForm } from './Management'
import { Modal, Submit, Failure, Loading, Avatar, State, PriorityIcon, date, relative } from './ui'
export function options(map: Record<string, string>) {
  return Object.entries(map).map(([key, name]) => (
    <option key={key} value={key}>
      {name}
    </option>
  ))
}
export function Editor({ options: opts, close }: { options: CreateOptions; close: () => void }) {
  const { projects, labels, members, base, open } = useSpace()
  const issue = opts.issue
  const [created, setCreated] = useState(false)
  const active = projects.filter((p) => !p.archived || issue?.projectId === p.id)
  const save = useSave<Issue>((r) => {
    close()
    if (issue) open(r.id)
  })
  if (!active.length && created)
    return (
      <Modal title="Creating project" close={close}>
        <Loading />
      </Modal>
    )
  if (!active.length)
    return (
      <Modal close={close} title="Create a project first">
        <ProjectForm done={() => setCreated(true)} />
      </Modal>
    )
  return (
    <Modal close={close} title={issue ? 'Edit ' + issue.key : 'Create issue'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget),
            data = Object.fromEntries(form)
          save.mutate({
            path: base + '/issues' + (issue ? '/' + issue.id : ''),
            method: issue ? 'PATCH' : 'POST',
            body: {
              ...data,
              labels: form.getAll('labels'),
              due: data.due || null,
              assigneeId: data.assigneeId || null,
              estimate: data.estimate ? Number(data.estimate) : null,
            },
          })
        }}
      >
        <label>
          Title
          <input
            name="title"
            defaultValue={issue?.title}
            required
            autoFocus
            maxLength={180}
            placeholder="What needs to happen?"
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={issue?.description}
            maxLength={12000}
            placeholder="Add context or acceptance criteria…"
          />
        </label>
        <div className="form-grid">
          <label>
            Project
            <select name="projectId" defaultValue={issue?.projectId || opts.projectId}>
              {active.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Assignee
            <select name="assigneeId" defaultValue={issue?.assigneeId || ''}>
              <option value="">Unassigned</option>
              {members.map(({ user }) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue={issue?.status || opts.status || 'BACKLOG'}>
              {options(statuses)}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue={issue?.priority || 'NONE'}>
              {options(priorities)}
            </select>
          </label>
          <label>
            Due date
            <input type="date" name="due" defaultValue={issue?.due?.slice(0, 10)} />
          </label>
          <label>
            Estimate (hours)
            <input
              type="number"
              name="estimate"
              min="0"
              max="999"
              defaultValue={issue?.estimate ?? ''}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {labels.map((l) => (
            <label key={l.id} className="chip">
              <input
                type="checkbox"
                name="labels"
                value={l.id}
                defaultChecked={issue?.labels.some((x) => x.labelId === l.id)}
              />
              {l.name}
            </label>
          ))}
        </div>
        <Failure error={save.error} />
        <Submit saving={save.isPending}>{issue ? 'Save changes' : 'Create issue'}</Submit>
      </form>
    </Modal>
  )
}
function Dependencies({ item }: { item: Detail }) {
  const { base, open, write } = useSpace()
  const graph = useQuery({ queryKey: [base, 'graph'], queryFn: () => api<Ref[]>(base + '/order') })
  const save = useSave()
  const path = base + '/issues/' + item.id + '/dependencies'
  return (
    <div className="relations">
      <h3>Dependencies</h3>
      {item.prerequisites.map(({ blocker: b }) => (
        <div key={b.id}>
          <button onClick={() => open(b.id)}>
            <State value={b.status} />
            {b.key} {b.title}
          </button>
          <ArrowRight />
          {item.key}
          {write && (
            <button
              aria-label={'Remove ' + b.key}
              onClick={() => save.mutate({ path: path + '/' + b.id, method: 'DELETE' })}
            >
              <X />
            </button>
          )}
        </div>
      ))}
      {item.dependents.map(({ issue: d }) => (
        <div key={d.id}>
          {item.key}
          <ArrowRight />
          <button onClick={() => open(d.id)}>
            <State value={d.status} />
            {d.key} {d.title}
          </button>
        </div>
      ))}
      {write && (
        <select
          aria-label="Blocked by"
          disabled={save.isPending}
          value=""
          onChange={(e) => save.mutate({ path, body: { blockerId: e.target.value } })}
        >
          <option value="" disabled>
            Add blocking issue…
          </option>
          {graph.data
            ?.filter((i) => i.id !== item.id && !item.prerequisites.some((p) => p.blocker.id === i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.key} {i.title}
              </option>
            ))}
        </select>
      )}
      <Failure error={save.error || graph.error} />
      <details>
        <summary>Suggested execution order</summary>
        <ol>
          {graph.data?.map((i, n) => (
            <li key={i.id}>
              <button onClick={() => open(i.id)}>
                {n + 1}. <State value={i.status} />
                {i.key} {i.title}
              </button>
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}
function Discussion({ item }: { item: Detail }) {
  const { base, write } = useSpace()
  const [body, set] = useState('')
  const save = useSave(() => set(''))
  return (
    <>
      <h3>Comments</h3>
      {item.comments.map((c) => (
        <div key={c.id} className="comment">
          <Avatar user={c.author} />
          <div>
            <b>{c.author.name}</b> <small>{relative(c.createdAt)}</small>
            <p>{c.body}</p>
          </div>
        </div>
      ))}
      {!item.comments.length && <small>No comments yet</small>}
      {write && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({ path: base + '/issues/' + item.id + '/comments', body: { body } })
          }}
        >
          <textarea
            placeholder="Add a comment…"
            required
            maxLength={3000}
            value={body}
            onChange={(e) => set(e.target.value)}
          />
          <Failure error={save.error} />
          <Submit saving={save.isPending}>Comment</Submit>
        </form>
      )}
      <h3>Activity</h3>
      {item.activities.map((a) => (
        <div className="event" key={a.id}>
          <CornerDownRight />
          <span>
            {a.actor.name} {a.text.split(' · ')[0]}
          </span>
          <small>{relative(a.createdAt)}</small>
        </div>
      ))}
    </>
  )
}
export function IssueDetail({ id, close }: { id: string; close: () => void }) {
  const { base, projects, members, write, edit, labels } = useSpace()
  const path = base + '/issues/' + id
  const { data: i, error } = useQuery({ queryKey: [path], queryFn: () => api<Detail>(path) })
  const save = useSave(),
    del = useSave(close)
  const member = (id: string | null) => members.find((m) => m.user.id === id)?.user
  return (
    <Modal wide title={i?.key || 'Issue'} close={close}>
      {error ? (
        <Failure error={error} />
      ) : !i ? (
        <Loading />
      ) : (
        <div className="detail">
          <article>
            <h1>{i.title}</h1>
            <p>{i.description || 'No description'}</p>
            <Dependencies item={i} />
            <Discussion key={id} item={i} />
          </article>
          <section className="properties">
            {write && (
              <div className="flex gap-1">
                <button className="outline-btn" onClick={() => edit({ issue: i })}>
                  <Pencil />
                  Edit issue
                </button>
                <button
                  aria-label="Delete issue"
                  onClick={() => {
                    if (confirm('Delete ' + i.key + ' and its comments?'))
                      del.mutate({ path, method: 'DELETE' })
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            )}
            <Failure error={save.error || del.error} />
            <label>
              Status
              <span>
                <State value={i.status} />
                <select
                  aria-label="Change status"
                  disabled={!write || save.isPending}
                  value={i.status}
                  onChange={(e) =>
                    save.mutate({ path, method: 'PATCH', body: { status: e.target.value } })
                  }
                >
                  {options(statuses)}
                </select>
              </span>
            </label>
            <label>
              Priority
              <span>
                <PriorityIcon value={i.priority} />
                <select
                  aria-label="Change priority"
                  disabled={!write || save.isPending}
                  value={i.priority}
                  onChange={(e) =>
                    save.mutate({ path, method: 'PATCH', body: { priority: e.target.value } })
                  }
                >
                  {options(priorities)}
                </select>
              </span>
            </label>
            <label>
              Project<b>{projects.find((p) => p.id === i.projectId)?.name}</b>
            </label>
            <label>
              Assignee
              <span>
                <Avatar user={member(i.assigneeId)} />
                {member(i.assigneeId)?.name || 'Unassigned'}
              </span>
            </label>
            <label>
              Reporter
              <span>
                <Avatar user={member(i.reporterId)} />
                {member(i.reporterId)?.name}
              </span>
            </label>
            <label>
              Labels
              <span>
                {labels
                  .filter((l) => i.labels.some((x) => x.labelId === l.id))
                  .map((l) => (
                    <b className="chip" key={l.id}>
                      {l.name}
                    </b>
                  ))}
              </span>
            </label>
            <label>
              Due date<b>{date(i.due)}</b>
            </label>
            <label>
              Estimate<b>{i.estimate === null ? '—' : i.estimate + 'h'}</b>
            </label>
            <small>Created {new Date(i.createdAt).toLocaleString()}</small>
            <small>Updated {relative(i.updatedAt)}</small>
          </section>
        </div>
      )}
    </Modal>
  )
}
