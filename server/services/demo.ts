import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { db, check } from '../config.js'
import { demo, labelDefaults, day, type Status, type Priority } from '../../shared/model.js'
const projects = [
  ['Atlas Web', 'Redesign the customer portal and improve navigation for larger accounts.', 18],
  ['Design System', 'Keep components accessible and consistent across product surfaces.', 28],
  ['Mobile App', 'Ship the next release of the iOS and Android clients.', 10],
  ['Platform API', 'Unify authentication and improve reliability of the public API.', 36],
] as const
const team = ['Alex Morgan', 'Maya Patel', 'Leo Chen', 'Sofia Reyes', 'Noah Kim', 'Ella Brooks']
// title, project, assignee, priority, labels, days from today, description
type Task = [string, number, number, Priority, number[], number | null, string]
const tasks: Record<Status, Task[]> = {
  BACKLOG: [
    [
      'Add keyboard shortcuts to command menu',
      0,
      3,
      'MEDIUM',
      [1, 5],
      7,
      'Support navigating results with arrow keys and closing the menu with Escape.',
    ],
    [
      'Explore offline sync for drafts',
      2,
      2,
      'LOW',
      [1],
      null,
      'Document how unsent drafts should merge when a device reconnects.',
    ],
    [
      'Audit API rate limits',
      3,
      4,
      'HIGH',
      [4, 7],
      11,
      'Review current limits for batch operations and provide response headers.',
    ],
    [
      'Document color tokens',
      1,
      1,
      'NONE',
      [6],
      null,
      'Include contrast examples for each semantic token.',
    ],
  ],
  TODO: [
    [
      'Fix layout shift on page load',
      0,
      1,
      'URGENT',
      [0],
      -1,
      'Reserve space for the account avatar before the user profile resolves. Reproduce on a slow mobile connection.',
    ],
    [
      'Build reusable date picker',
      1,
      0,
      'HIGH',
      [3, 5],
      3,
      'Include a keyboard-accessible calendar with locale-aware date formatting.',
    ],
    [
      'Add CSV export for reports',
      0,
      5,
      'MEDIUM',
      [1],
      5,
      'Support downloading filtered rows with a header and UTF-8 encoding.',
    ],
    [
      'Improve empty search states',
      2,
      3,
      'LOW',
      [2],
      null,
      'Suggest clearing active filters before showing onboarding tips.',
    ],
    [
      'Write webhook setup guide',
      3,
      2,
      'MEDIUM',
      [6],
      9,
      'Include delivery retries, payload examples and testing locally.',
    ],
  ],
  IN_PROGRESS: [
    [
      'Implement OAuth sign-in flow',
      3,
      0,
      'HIGH',
      [1, 4],
      2,
      'Connect the provider callback to session creation. Handle expired authorization codes and preserve the original destination after sign-in.',
    ],
    [
      'Redesign account settings',
      0,
      1,
      'MEDIUM',
      [3],
      4,
      'Group preferences by profile, account and notification settings. Review the small-screen layout with the team.',
    ],
    [
      'Resolve duplicate push notifications',
      2,
      4,
      'URGENT',
      [0],
      0,
      'Ignore repeated delivery IDs after the app resumes from the background.',
    ],
    [
      'Optimize dashboard queries',
      3,
      2,
      'HIGH',
      [2, 4],
      6,
      'Remove repeated project lookups when loading the overview.',
    ],
  ],
  IN_REVIEW: [
    [
      'Update navigation components',
      1,
      5,
      'MEDIUM',
      [5],
      1,
      'Align focus rings and active states across compact and expanded navigation.',
    ],
    [
      'Fix timeout on large uploads',
      3,
      2,
      'HIGH',
      [0, 4],
      3,
      'Stream larger files in chunks. Verify the progress indicator resumes after a retry.',
    ],
    [
      'Add onboarding checklist',
      0,
      3,
      'LOW',
      [1],
      5,
      'Guide first-time users through account setup without blocking the home screen.',
    ],
  ],
  DONE: [
    ['Set up database migrations', 3, 4, 'HIGH', [4], -1, 'Run migrations as a separate release step.'],
    [
      'Create typography scale',
      1,
      1,
      'MEDIUM',
      [3],
      -3,
      'Define size, weight and line height for headings, captions and body text.',
    ],
    [
      'Fix mobile header overflow',
      2,
      0,
      'HIGH',
      [0],
      -5,
      'Truncate long account names and keep the menu button visible.',
    ],
    [
      'Publish API reference',
      3,
      5,
      'LOW',
      [6],
      -9,
      'List authentication requirements and response formats.',
    ],
    [
      'Add focus states to buttons',
      1,
      3,
      'MEDIUM',
      [2],
      -11,
      'Cover icon-only controls and disabled states.',
    ],
    [
      'Review permissions matrix',
      3,
      4,
      'MEDIUM',
      [7],
      -18,
      'Confirm the read-only role is covered in the route tests.',
    ],
    [
      'Map checkout journey',
      0,
      3,
      'LOW',
      [3],
      -29,
      'Document common support requests and friction points.',
    ],
    ['Configure preview builds', 2, 2, 'MEDIUM', [2], -39, 'Build the client on each pull request.'],
    [
      'Define release checklist',
      0,
      0,
      'LOW',
      [6],
      -49,
      'Capture database, support and deployment steps.',
    ],
  ],
}
const at = (days: number) => new Date(Date.now() + days * 86400000)
const date = (days: number) => new Date(day(at(days)))
export async function createDemo(template = false) {
  const id = template ? 'demo-template' : randomUUID()
  const hash = template ? await bcrypt.hash(demo.password, 12) : '!'
  return db.$transaction(
    async (tx) => {
      if (!template) {
        // A single template lock bounds simultaneous allocations, even across processes.
        await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = 'demo-template' FOR UPDATE`
        const active = await tx.workspace.count({ where: { demoExpires: { gt: new Date() } } })
        check(active < 400, 429, 'Demo capacity reached. Please try again later.')
      }
      const users = team.map((name, index) => ({
        id: id + '-u' + index,
        name,
        email: template && !index ? demo.email : id + '-' + index + '@demo.invalid',
        passwordHash: index ? '!' : hash,
      }))
      await tx.user.createMany({ data: users })
      const uid = (index: number) => users[index].id
      const projectId = (n: number) => id + '-p' + n
      const labelId = (n: number) => id + '-l' + n
      const issueId = (n: number) => id + '-i' + n
      const list = Object.entries(tasks).flatMap(([status, entries]) =>
        entries.map((task, position) => ({ task, status: status as Status, position })),
      )
      await tx.workspace.create({
        data: {
          id,
          name: 'Orbit Studio',
          counter: 100 + list.length,
          demoExpires: template ? null : at(1),
          members: {
            create: users.map((u, n) => ({
              userId: u.id,
              role: n === 1 ? 'OWNER' : n === 2 ? 'ADMIN' : 'MEMBER',
            })),
          },
          projects: {
            create: projects.map(([name, description, d], n) => ({
              id: projectId(n),
              name,
              description,
              deadline: date(d),
            })),
          },
          labels: { create: labelDefaults.map((l, n) => ({ ...l, id: labelId(n) })) },
        },
      })
      const issues = list.map(
        ({ task: [title, p, u, priority, , due, description], status, position }, n) => ({
          id: issueId(n),
          workspaceId: id,
          key: 'DEV-' + (101 + n),
          projectId: projectId(p),
          assigneeId: uid(u),
          reporterId: uid((u + 1) % team.length),
          priority,
          status,
          title,
          description,
          position,
          estimate: [3, 5, 8, 2][n % 4],
          due: due === null ? null : date(due),
          createdAt: at(status === 'DONE' ? due! - 6 : -12 - n),
          updatedAt: at(status === 'DONE' ? due! : -n / 20 - 0.01),
          completedAt: status === 'DONE' ? at(due!) : null,
        }),
      )
      await tx.issue.createMany({ data: issues })
      await tx.issueLabel.createMany({
        data: list.flatMap(({ task }, n) =>
          task[4].map((l) => ({ workspaceId: id, issueId: issueId(n), labelId: labelId(l) })),
        ),
      })
      await tx.dependency.createMany({
        data: [
          [16, 9],
          [9, 14],
          [14, 0],
          [10, 5],
          [11, 1],
          [17, 13],
        ].map(([a, b]) => ({ workspaceId: id, blockerId: issueId(a), issueId: issueId(b) })),
      })
      await tx.activity.createMany({
        data: issues.flatMap((i) => [
          {
            workspaceId: id,
            issueId: i.id,
            actorId: i.reporterId,
            createdAt: i.createdAt,
            text: 'created · ' + i.key + ' ' + i.title,
          },
          {
            workspaceId: id,
            issueId: i.id,
            actorId: i.assigneeId,
            createdAt: i.updatedAt,
            text: (i.completedAt ? 'completed' : 'updated') + ' · ' + i.key + ' ' + i.title,
          },
        ]),
      })
      const comments: [number, number, string][] = [
        [9, 2, 'The callback endpoint is ready. Can we cover a cancelled login in the tests?'],
        [9, 0, 'Yes, I’ve added a case for that and one for expired codes.'],
        [0, 0, 'Let’s keep the shortcuts consistent with the issue list.'],
        [4, 1, 'Reproduced this with an uncached profile photo.'],
        [4, 3, 'The fallback should use the same size as the loaded image.'],
        [10, 3, 'I left a note about how the toggles wrap on small screens.'],
        [11, 2, 'I can reproduce this after switching networks.'],
        [13, 1, 'The focus states look good in both themes.'],
        [14, 4, 'Verified with a 25 MB sample on staging.'],
        [17, 5, 'Updated the component examples to use the new weights.'],
      ]
      await tx.comment.createMany({
        data: comments.map(([n, u, body], j) => ({
          body,
          issueId: issueId(n),
          authorId: uid(u),
          createdAt: at((j - comments.length) / 20),
        })),
      })
      await tx.notification.createMany({
        data: [
          {
            workspaceId: id,
            userId: uid(0),
            text: 'Maya Patel assigned DEV-106 to you',
            createdAt: at(-0.1),
          },
          {
            workspaceId: id,
            userId: uid(0),
            text: 'Leo Chen commented on DEV-110',
            read: true,
            createdAt: at(-0.5),
          },
        ],
      })
      return uid(0)
    },
    { timeout: 20000 },
  )
}
export async function pruneDemos() {
  const expired = await db.workspace.findMany({
    where: { demoExpires: { lt: new Date() } },
    select: { id: true },
    take: 25,
  })
  for (const { id } of expired)
    await db.$transaction(async (tx) => {
      const where = { workspaceId: id }
      await tx.issue.deleteMany({ where })
      await tx.label.deleteMany({ where })
      await tx.activity.deleteMany({ where })
      await tx.notification.deleteMany({ where })
      await tx.project.deleteMany({ where })
      await tx.workspace.deleteMany({ where: { id } })
      await tx.user.deleteMany({ where: { email: { startsWith: id + '-', endsWith: '@demo.invalid' } } })
    })
}
