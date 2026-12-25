import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  pointerWithin,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useMutation } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { statuses, type Issue, type Status, type Page } from '../shared/model'
import { Meta, Tags } from './Issues'
import { Failure, PriorityIcon, State } from './ui'
import { api, cache, refresh, useSpace } from './api'
const columns = Object.keys(statuses) as Status[]
type Move = { item: Issue; status: Status; beforeId: string | null }
function Face({ item }: { item: Issue }) {
  return (
    <>
      <div className="card-head">
        <small>{item.key}</small>
        <PriorityIcon value={item.priority} />
      </div>
      <b>{item.title}</b>
      <Tags item={item} />
      <Meta item={item} />
    </>
  )
}
function Card({ item, move, disabled }: { item: Issue; move: (args: Move) => void; disabled: boolean }) {
  const { open } = useSpace()
  const drag = useDraggable({ id: item.id, disabled })
  const drop = useDroppable({ id: item.id })
  return (
    <button
      ref={(node) => {
        drag.setNodeRef(node)
        drop.setNodeRef(node)
      }}
      className={'ticket ' + (drag.isDragging ? 'ghost' : drop.isOver ? 'target' : '')}
      {...drag.listeners}
      onClick={() => open(item.id)}
      title="Open issue · Alt + arrows to move"
      onKeyDown={(e) => {
        if (disabled || !e.altKey || !e.key.startsWith('Arrow')) return
        e.preventDefault()
        const direction = e.key.slice(5)
        const status =
          columns[
            columns.indexOf(item.status) + (direction === 'Left' ? -1 : direction === 'Right' ? 1 : 0)
          ]
        if (!status) return
        const cards = Array.from(
          e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[data-card]'),
        )
        const index = cards.indexOf(e.currentTarget)
        if ((direction === 'Up' && !index) || (direction === 'Down' && index === cards.length - 1))
          return
        const beforeId =
          status !== item.status
            ? null
            : cards[index + (direction === 'Up' ? -1 : 2)]?.dataset.card || null
        move({ item, status, beforeId })
      }}
      data-card={item.id}
      aria-keyshortcuts={disabled ? undefined : 'Alt+ArrowRight Alt+ArrowLeft Alt+ArrowUp Alt+ArrowDown'}
    >
      <Face item={item} />
    </button>
  )
}
function Column({
  status,
  items,
  projectId,
  move,
  disabled,
}: {
  status: Status
  items: Issue[]
  projectId?: string
  move: (args: Move) => void
  disabled: boolean
}) {
  const { edit, write } = useSpace()
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section data-column={status} ref={setNodeRef} className={'lane ' + (isOver ? 'over' : '')}>
      <div className="lane-head">
        <State value={status} />
        <h2>{statuses[status]}</h2>
        <small>{items.length}</small>
        {write && (
          <button
            className="icon ml-auto"
            aria-label={'Add issue to ' + statuses[status]}
            onClick={() => edit({ status, projectId })}
          >
            <Plus />
          </button>
        )}
      </div>
      {items.map((item) => (
        <Card item={item} key={item.id} move={move} disabled={disabled} />
      ))}
      {!items.length && <div className="drop">No issues</div>}
      {write && (
        <button className="add" onClick={() => edit({ status, projectId })}>
          <Plus />
          Add issue
        </button>
      )}
    </section>
  )
}
export function Board({ data, url, projectId }: { data: Page; url: string; projectId?: string }) {
  const { base, write } = useSpace()
  const [active, set] = useState<Issue>()
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  )
  const change = useMutation({
    mutationFn: ({ item, status, beforeId }: Move) =>
      api(base + '/issues/' + item.id + '/move', 'PATCH', { status, beforeId }),
    onMutate: async ({ item, status, beforeId }) => {
      await cache.cancelQueries({ queryKey: [url] })
      const previous = cache.getQueryData<Page>([url]) || data
      const items = previous.items.filter((i) => i.id !== item.id)
      const index = items.findIndex((i) => i.id === beforeId)
      items.splice(index < 0 ? items.length : index, 0, { ...item, status })
      cache.setQueryData([url], { ...previous, items })
      return previous
    },
    onError: (_e, _input, previous) => cache.setQueryData([url], previous),
    onSettled: () => refresh(),
  })
  function end({ over, active: source }: DragEndEvent) {
    set(undefined)
    if (!over || !active || over.id === active.id) return
    const target = data.items.find((i) => i.id === over.id)
    const status = target?.status || (over.id as Status)
    const siblings = data.items.filter((i) => i.status === status && i.id !== active.id)
    const rect = source.rect.current.translated
    const below = rect && rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2
    const beforeId = target ? siblings[siblings.indexOf(target) + (below ? 1 : 0)]?.id || null : null
    change.mutate({ item: active, status, beforeId })
  }
  return (
    <>
      <Failure error={change.error} />
      <DndContext
        sensors={sensors}
        collisionDetection={(args) => {
          const hits = pointerWithin(args)
          return hits.sort(
            (a, b) =>
              Number(columns.includes(a.id as Status)) - Number(columns.includes(b.id as Status)),
          )
        }}
        onDragStart={(e) => set(data.items.find((i) => i.id === e.active.id))}
        onDragCancel={() => set(undefined)}
        onDragEnd={end}
      >
        <div className="board">
          {columns.map((status) => (
            <Column
              key={status}
              status={status}
              projectId={projectId}
              items={data.items.filter((i) => i.status === status)}
              move={change.mutate}
              disabled={!write || change.isPending}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {active && (
            <div className="ticket floating">
              <Face item={active} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </>
  )
}
