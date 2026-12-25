import { useQuery } from '@tanstack/react-query'
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts'
import { Link } from 'react-router-dom'
import { statuses, type Status } from '../shared/model'
import { api, useSpace } from './api'
import { Failure, Loading, ProjectMark, State, date, statusColors } from './ui'
import { Progress } from './Management'
import { ActivityPage } from './Live'
const names = {
  open: 'Open issues',
  completed: 'Completed',
  overdue: 'Overdue',
  blocked: 'Blocked',
  mine: 'Assigned to me',
}
type Overview = {
  counts: Record<keyof typeof names, number>
  distribution: { status: Status; count: number }[]
  trend: { date: string; completed: number }[]
}
export default function Overview() {
  const { base, projects } = useSpace()
  const { data, error } = useQuery({
    queryKey: [base, 'overview'],
    queryFn: () => api<Overview>(base + '/overview'),
  })
  if (error) return <Failure error={error} />
  if (!data) return <Loading />
  return (
    <div className="page">
      <h1>Overview</h1>
      <div className="metrics">
        {(Object.keys(names) as (keyof typeof names)[]).map((k) => (
          <div key={k}>
            <small>{names[k]}</small>
            <strong>{data.counts[k]}</strong>
          </div>
        ))}
      </div>
      <div className="analytics">
        <section>
          <h2>Weekly completions</h2>
          <p>8 weeks ending today · UTC</p>
          <ResponsiveContainer
            width="100%"
            height={208}
            minWidth={1}
            initialDimension={{ width: 400, height: 208 }}
          >
            <BarChart data={data.trend}>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickFormatter={date}
                fontSize={11}
                axisLine={false}
                tickLine={false}
              />
              <YAxis width={26} fontSize={11} allowDecimals={false} axisLine={false} tickLine={false} />
              <Tooltip
                labelFormatter={(x) => date(String(x))}
                contentStyle={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
                cursor={{ fill: 'var(--wash)' }}
              />
              <Bar
                dataKey="completed"
                fill="var(--accent)"
                maxBarSize={28}
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section>
          <h2>Issue status</h2>
          <div className="distribution">
            {data.distribution.map((d) => (
              <span key={d.status} style={{ flexGrow: d.count, background: statusColors[d.status] }} />
            ))}
          </div>
          {data.distribution.map((d) => (
            <Link className="stat" key={d.status} to={'/issues?status=' + d.status}>
              <State value={d.status} />
              {statuses[d.status]}
              <b className="ml-auto">{d.count}</b>
            </Link>
          ))}
        </section>
        <ActivityPage compact />
        <section>
          <h2>Project progress</h2>
          {projects.map(
            (p, index) =>
              !p.archived && (
                <Link className="record" key={p.id} to={'/board?projectId=' + p.id}>
                  <ProjectMark index={index} />
                  <b className="grow">{p.name}</b>
                  <small>
                    {p.done}/{p.total}
                  </small>
                  <Progress project={p} />
                </Link>
              ),
          )}
          {!projects.some((p) => !p.archived) && <p>No active projects</p>}
        </section>
      </div>
    </div>
  )
}
