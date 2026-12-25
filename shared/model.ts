export const statuses = {
  BACKLOG: 'Backlog',
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
}
export const priorities = {
  URGENT: 'Urgent',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  NONE: 'No priority',
}
export const roles = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member', VIEWER: 'Viewer' }
export type Status = keyof typeof statuses
export type Priority = keyof typeof priorities
export type Role = keyof typeof roles
export type Person = { id: string; name: string; email: string }
export type Membership = { user: Person; role: Role }
export type Session = {
  user: Person
  workspaces: { id: string; name: string; role: Role }[]
  invitations: { id: string; workspace: { name: string } }[]
}
export type Project = {
  id: string
  name: string
  description: string
  archived: boolean
  deadline: string | null
  total: number
  done: number
}
export type Label = { id: string; name: string; color: string }
export type Space = {
  members: Membership[]
  labels: Label[]
  projects: Project[]
  invitations: { id: string; email: string; role: Role }[]
}
export type Ref = { id: string; key: string; title: string; status: Status }
export type Issue = Ref & {
  description: string
  projectId: string
  priority: Priority
  reporterId: string
  assigneeId: string | null
  due: string | null
  estimate: number | null
  createdAt: string
  updatedAt: string
  labels: { labelId: string }[]
  prerequisites: { blocker: Ref }[]
  _count: { comments: number }
}
export type Feed = { id: string; actor: Person; text: string; issueId: string | null; createdAt: string }
export type Detail = Issue & {
  comments: { id: string; body: string; author: Person; createdAt: string }[]
  activities: Feed[]
  dependents: { issue: Ref }[]
}
export type Page = { items: Issue[]; total: number }
export type Notice = { id: string; read: boolean; text: string; createdAt: string }
export const labelDefaults = [
  ['Bug', '#df5753'],
  ['Feature', '#8264d9'],
  ['Improvement', '#478ae5'],
  ['Design', '#dd729e'],
  ['Backend', '#db972b'],
  ['Frontend', '#16a58a'],
  ['Docs', '#778497'],
  ['Security', '#df774d'],
].map(([name, color]) => ({ name, color }))
export const demo = { email: 'alex@example.com', password: 'DevTrack-demo-2026' }
export const day = (d = new Date()) => d.toISOString().slice(0, 10)
