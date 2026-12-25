import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import { type Notice, type Feed } from '../shared/model'
import { api, refresh, useSave, useSpace } from './api'
import { Failure, Loading, Avatar, relative } from './ui'
export function useLive(workspaceId: string) {
  const [live, set] = useState(true)
  useEffect(() => {
    const socket = io({ auth: { workspaceId }, transports: ['websocket'] })
    socket.on('connect', () => {
      set(true)
      refresh()
    })
    socket.on('changed', refresh)
    socket.on('connect_error', () => set(false))
    socket.on('disconnect', (reason) => {
      set(false)
      if (reason === 'io server disconnect') refresh()
    })
    const retry = setInterval(() => {
      if (!socket.connected) {
        socket.connect()
        refresh()
      }
    }, 15000)
    return () => {
      clearInterval(retry)
      socket.disconnect()
    }
  }, [workspaceId])
  return live
}
export function useNotices(base: string) {
  return useQuery({
    queryKey: [base, 'notifications'],
    queryFn: () => api<Notice[]>(base + '/notifications'),
  })
}
export function Notifications() {
  const { base } = useSpace(),
    query = useNotices(base),
    save = useSave()
  const read = (id: string) => save.mutate({ path: base + '/notifications/' + id, method: 'PATCH' })
  return (
    <>
      <Failure error={query.error || save.error} />
      {query.data?.some((n) => !n.read) && (
        <button className="link" onClick={() => read('all')}>
          Mark all as read
        </button>
      )}
      {query.data?.map((n) => (
        <button key={n.id} className="record w-full" disabled={n.read} onClick={() => read(n.id)}>
          {!n.read && <i className="dot" />}
          {n.text}
          <small className="ml-auto">{relative(n.createdAt)}</small>
        </button>
      ))}
      {query.data?.length === 0 && <div className="empty">No notifications yet</div>}
    </>
  )
}
export function ActivityPage({ compact = false }: { compact?: boolean }) {
  const { base, open } = useSpace()
  const query = useQuery({
    queryKey: [base, 'activity'],
    queryFn: () => api<Feed[]>(base + '/activity'),
  })
  return (
    <section className={compact ? '' : 'page'}>
      {compact ? <h2>Recent activity</h2> : <h1>Activity</h1>}
      <Failure error={query.error} />
      {query.isLoading && <Loading />}
      {query.data?.slice(0, compact ? 6 : 100).map((a) => (
        <button
          key={a.id}
          className="record w-full"
          disabled={!a.issueId}
          onClick={() => open(a.issueId!)}
        >
          <Avatar user={a.actor} />
          <span>
            <b>{a.actor.name}</b> {a.text}
          </span>
          <small className="ml-auto">{relative(a.createdAt)}</small>
        </button>
      ))}
      {query.data?.length === 0 && <div className="empty">New workspace activity will appear here.</div>}
    </section>
  )
}
