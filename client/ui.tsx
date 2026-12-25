import { useRef, useEffect, useState, type ReactNode } from 'react'
import {
  X,
  LoaderCircle,
  AlertCircle,
  CircleDashed,
  Circle,
  CircleCheck,
  CircleDot,
  Minus,
  SignalHigh,
  SignalMedium,
  SignalLow,
  OctagonAlert,
  Box,
  Layers,
  Smartphone,
  Globe,
  Database,
} from 'lucide-react'
import { statuses, priorities, type Status, type Priority, type Person } from '../shared/model'
export function Brand() {
  return (
    <strong className="brand">
      <img src="/mark.svg" width="26" alt="" />
      DevTrack
    </strong>
  )
}
export function Loading() {
  return (
    <div className="empty">
      <LoaderCircle className="animate-spin" /> Loading…
    </div>
  )
}
export function Startup({ message = 'Opening DevTrack…' }: { message?: string }) {
  const [slow, set] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => set(true), 3000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="startup" role="status">
      <Brand />
      <div>
        <LoaderCircle className="animate-spin" />
        {message}
      </div>
      {slow && (
        <p>
          The free server may be waking up. The first visit after inactivity can take about a minute.
        </p>
      )}
    </div>
  )
}
export function Failure({ error }: { error: Error | null }) {
  return error ? (
    <p className="error" role="alert">
      <AlertCircle />
      {error.message}
    </p>
  ) : null
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
export function Avatar({ user }: { user?: Person }) {
  if (!user)
    return (
      <span className="avatar unassigned" title="Unassigned">
        <CircleDashed />
      </span>
    )
  const palette = ['#387baa', '#8660bd', '#166f65', '#b75d37', '#5166c1', '#a14977', '#647444']
  const color = palette[(user.name.charCodeAt(0) + user.name.length * 3) % palette.length]
  return (
    <span
      title={user.name}
      className="avatar"
      style={{ color, background: 'color-mix(in srgb, ' + color + ' 16%, white)' }}
    >
      {user.name
        .split(/\s+/)
        .map((x) => x[0])
        .slice(0, 2)}
    </span>
  )
}
export const statusColors = {
  BACKLOG: '#9499a6',
  TODO: '#9399a6',
  IN_PROGRESS: '#e6a318',
  IN_REVIEW: '#9470db',
  DONE: '#27a579',
}
export function State({ value }: { value: Status }) {
  const Icon = {
    BACKLOG: CircleDashed,
    TODO: Circle,
    IN_PROGRESS: Circle,
    IN_REVIEW: CircleDot,
    DONE: CircleCheck,
  }[value]
  return (
    <span className={'state ' + value} title={statuses[value]} style={{ color: statusColors[value] }}>
      <Icon />
    </span>
  )
}
export function PriorityIcon({ value }: { value: Priority }) {
  const Icon = {
    URGENT: OctagonAlert,
    HIGH: SignalHigh,
    MEDIUM: SignalMedium,
    LOW: SignalLow,
    NONE: Minus,
  }[value]
  return (
    <span className={'priority ' + value} title={priorities[value]}>
      <Icon />
    </span>
  )
}
export function ProjectMark({ index }: { index: number }) {
  const i = Math.max(0, index) % 5,
    Icon = [Globe, Layers, Smartphone, Database, Box][i]
  return <Icon style={{ color: ['#5274dd', '#a36ccf', '#de8a41', '#19a483', '#758296'][i] }} />
}
export function date(value?: string | null) {
  return value
    ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    : 'No date'
}
export function relative(value: string) {
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000))
  return mins < 1
    ? 'just now'
    : mins < 60
      ? mins + 'm ago'
      : mins < 1440
        ? Math.floor(mins / 60) + 'h ago'
        : mins < 10080
          ? Math.floor(mins / 1440) + 'd ago'
          : date(value)
}
export function Submit({ saving, children }: { saving: boolean; children: ReactNode }) {
  return (
    <button disabled={saving} className="primary" type="submit">
      {saving ? <LoaderCircle className="animate-spin" /> : null}
      {children}
    </button>
  )
}
