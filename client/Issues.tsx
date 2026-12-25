import { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  SlidersHorizontal,
  List,
  Columns3,
  CalendarDays,
  MessageSquare,
  LockKeyhole,
  ChevronDown,
  Plus,
  ArrowUpDown,
} from 'lucide-react'
import { type Issue, type Page, statuses, priorities, day, type Status } from '../shared/model'
import { api, useSpace, useDebounce } from './api'
import { State, Avatar, Failure, Loading, PriorityIcon, date } from './ui'
import { options } from './Detail'
import { Board } from './Board'
export function Tags({ item }: { item: Issue }) {
  const { labels } = useSpace()
  return (
    <span className="tags">
      {labels
        .filter((l) => item.labels.some((x) => x.labelId === l.id))
        .map((l) => (
          <span key={l.id} className="chip">
            <i style={{ background: l.color }} />
            {l.name}
          </span>
        ))}
    </span>
  )
}
export function Meta({ item: i }: { item: Issue }) {
  const { members } = useSpace()
  return (
    <span className="meta">
      {i.status !== 'DONE' && i.prerequisites.some((p) => p.blocker.status !== 'DONE') && (
        <span className="late" title="Blocked">
          <LockKeyhole />
        </span>
      )}
      {!!i._count.comments && (
        <span>
          <MessageSquare />
          {i._count.comments}
        </span>
      )}
      {i.due && (
        <span className={i.status !== 'DONE' && i.due.slice(0, 10) < day() ? 'late' : ''}>
          <CalendarDays />
          {date(i.due)}
        </span>
      )}
      <Avatar user={members.find((m) => m.user.id === i.assigneeId)?.user} />
    </span>
  )
}
function Row({ item: i, close }: { item: Issue; close?: () => void }) {
  const { open, projects } = useSpace()
  return (
    <button
      className="issue-row"
      onClick={() => {
        close?.()
        open(i.id)
      }}
    >
      <PriorityIcon value={i.priority} />
      <small>{i.key}</small>
      <State value={i.status} />
      <b className="truncate">{i.title}</b>
      {!close && (
        <>
          <Tags item={i} />
          <small className="project-name truncate">
            {projects.find((p) => p.id === i.projectId)?.name}
          </small>
          <Meta item={i} />
        </>
      )}
    </button>
  )
}
export function SearchDialog({ close }: { close: () => void }) {
  const [q, set] = useState('')
  const { base } = useSpace()
  const url = base + '/issues?q=' + encodeURIComponent(useDebounce(q))
  const { data, error } = useQuery({ queryKey: [url], queryFn: () => api<Page>(url) })
  return (
    <>
      <input
        autoFocus
        type="text"
        placeholder="Find an issue by ID or title"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <Failure error={error} />
      {data?.items.map((i) => (
        <Row item={i} key={i.id} close={close} />
      ))}
      {data?.total === 0 && <div className="empty">No issues found</div>}
    </>
  )
}
function Group({ status, items, projectId }: { status: Status; items: Issue[]; projectId?: string }) {
  const [hide, toggle] = useState(false)
  const { write, edit } = useSpace()
  return (
    <section>
      <div className="group-head">
        <button onClick={() => toggle(!hide)}>
          <ChevronDown className={hide ? '-rotate-90' : ''} />
          <State value={status} />
          {statuses[status]}
          <small>{items.length}</small>
        </button>
        {write && (
          <button title="Add issue" onClick={() => edit({ status, projectId })}>
            <Plus />
          </button>
        )}
      </div>
      {!hide && items.map((item) => <Row key={item.id} item={item} />)}
    </section>
  )
}
export function Issues({ mode }: { mode: string }) {
  const { base, projects, members, labels, me } = useSpace()
  const [params, set] = useSearchParams()
  const board = mode === 'board',
    mine = mode === 'mine'
  const [input, search] = useState(params.get('q') || ''),
    term = useDebounce(input)
  const [expanded, show] = useState(false)
  const change = useCallback(
    (key: string, value: string) =>
      set(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.delete('page')
          if (value) p.set(key, value)
          else p.delete(key)
          return p
        },
        { replace: true },
      ),
    [set],
  )
  const source = params.get('q') || ''
  useEffect(() => {
    search(source)
  }, [source])
  useEffect(() => {
    if (term !== source && term === input) change('q', term)
  }, [term, source, input, change])
  const p = new URLSearchParams(params)
  if (board) p.set('board', '1')
  if (mine) p.set('assigneeId', me.user.id)
  const url = base + '/issues?' + p
  const { data, error } = useQuery({ queryKey: [url], queryFn: () => api<Page>(url) })
  const project = projects.find((x) => x.id === p.get('projectId'))
  const filters: Record<string, [string, Record<string, string>]> = {
    projectId: ['All projects', Object.fromEntries(projects.map((x) => [x.id, x.name]))],
    status: ['Status', statuses],
    priority: ['Priority', priorities],
    assigneeId: [
      'Assignee',
      { none: 'Unassigned', ...Object.fromEntries(members.map((m) => [m.user.id, m.user.name])) },
    ],
    labelId: ['Label', Object.fromEntries(labels.map((l) => [l.id, l.name]))],
    due: ['Due date', { overdue: 'Overdue', today: 'Today', week: 'Next 7 days', none: 'No date' }],
  }
  if (mine) delete filters.assigneeId
  const count = Object.keys(filters).filter((k) => params.has(k)).length
  const page = Number(params.get('page') || 1)
  const link = new URLSearchParams(params)
  link.delete('page')
  if (mine) link.set('assigneeId', me.user.id)
  return (
    <div className="issues">
      <div className="title">
        <h1>
          {project?.name || (mine ? 'My issues' : 'All issues')} {data && <small>{data.total}</small>}
        </h1>
        <div className="switch">
          <Link className={!board ? 'active' : ''} to={'/' + (mine ? 'mine' : 'issues') + '?' + link}>
            <List />
            List
          </Link>
          <Link className={board ? 'active' : ''} to={'/board?' + link}>
            <Columns3 />
            Board
          </Link>
        </div>
      </div>
      <div className="toolbar">
        <label className="find">
          <Search />
          <input
            type="search"
            value={input}
            placeholder="Search issues…"
            onChange={(e) => search(e.target.value)}
            maxLength={180}
          />
        </label>
        <button className={'outline-btn ' + (expanded ? 'active' : '')} onClick={() => show(!expanded)}>
          <SlidersHorizontal />
          Filter {count || ''}
        </button>
        {!!count && (
          <button className="link" onClick={() => set({})}>
            Clear
          </button>
        )}
        {!board && (
          <label className="sort ml-auto">
            <ArrowUpDown />
            <select
              aria-label="Sort"
              value={p.get('sort') || ''}
              onChange={(e) => change('sort', e.target.value)}
            >
              <option value="">Group by status</option>
              {options({ createdAt: 'Newest', priority: 'Priority', due: 'Deadline' })}
            </select>
          </label>
        )}
        {board && (
          <div className="team-filter ml-auto">
            {members.slice(0, 6).map(({ user }) => (
              <button
                key={user.id}
                className={params.get('assigneeId') === user.id ? 'chosen' : ''}
                onClick={() => change('assigneeId', params.get('assigneeId') === user.id ? '' : user.id)}
              >
                <Avatar user={user} />
              </button>
            ))}
          </div>
        )}
      </div>
      {expanded && (
        <div className="filters">
          {Object.entries(filters).map(([key, [title, map]]) => (
            <select
              key={key}
              aria-label={title}
              value={params.get(key) || ''}
              onChange={(e) => change(key, e.target.value)}
            >
              <option value="">{title}</option>
              {options(map)}
            </select>
          ))}
        </div>
      )}
      {error ? (
        <Failure error={error} />
      ) : !data ? (
        <Loading />
      ) : board ? (
        <Board url={url} data={data} projectId={project?.id} />
      ) : (
        <div className="list-scroll">
          {p.get('sort')
            ? data.items.map((item) => <Row key={item.id} item={item} />)
            : (Object.keys(statuses) as Status[]).map((s) => {
                const items = data.items.filter((i) => i.status === s)
                return (
                  !!items.length && <Group status={s} items={items} projectId={project?.id} key={s} />
                )
              })}
          {!data.items.length && <div className="empty">No issues match this view</div>}
          {(page > 1 || data.total > 30) && (
            <div className="pager">
              <button disabled={page === 1} onClick={() => change('page', String(page - 1))}>
                Previous
              </button>
              Page {page}
              <button
                disabled={data.total <= page * 30}
                onClick={() => change('page', String(page + 1))}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
