# DevTrack

[Open the live demo](https://devtrack-orbit.onrender.com) · [Code walkthrough and interview guide](INTERVIEW_GUIDE.md) · [CI runs](https://github.com/tanbirchauhan7-gif/DevTrack/actions)

DevTrack is a shared issue tracker for software teams. A list shows who owns the work and when it is due. A board shows where it stands. A dependency graph answers a different question — which work has to finish first?

## Try the demo

Choose **Explore demo workspace** on the sign-in screen. Manual demo sign-in uses `alex@example.com` and `DevTrack-demo-2026`. These public sample values only create temporary sessions. Each login creates a separate Orbit Studio workspace with four projects, six synthetic members, 25 issues, comments and a dependency chain. A demo member can move and edit issues but cannot administer the team or create workspaces.

1. Open **DEV-110** and follow the arrows to its prerequisite and dependent.
2. Try adding **DEV-115** as a blocker of **DEV-110**. The server rejects the cycle and leaves the graph intact.
3. Duplicate the tab, drag a card in the first tab and watch the second update. Reload to check persistence.
4. Switch to **List**, filter by priority, then open **Overview** to see completion and workload.

The demo session lasts one day. Expired workspaces are removed in batches on later demo sign-ins. Register separately for a persistent workspace and owner permissions. Invitations are in-app for registered accounts. Use synthetic data on this portfolio deployment.

The free web service can take about a minute to wake up. Render controls the first response. After the page loads, DevTrack shows progress while the session or database starts.

![Kanban board in dark mode](docs/dark.png)

<details>
<summary>Issue list, details, analytics and responsive layouts</summary>

![Light board](docs/board.png)
![Grouped issue list](docs/list.png)
![Issue properties, dependencies and discussion](docs/detail.png)
![Workspace metrics calculated from issues](docs/overview.png)

<img src="docs/tablet.png" width="400" alt="Tablet overview"> <img src="docs/mobile.png" width="228" alt="Mobile board"> <img src="docs/mobile-detail.png" width="228" alt="Mobile issue">

</details>

## Engineering highlights

- **Dependency safety** — a workspace row lock covers the graph read, candidate edge validation and insert. Iterative DFS detects back edges. Reverse finishing order gives one valid execution sequence.
- **Concurrent boards** — dnd-kit supports pointer and touch input. A move carries a target status and a sibling ID. The client snapshots the current query and rolls back a failed mutation. A successful transaction broadcasts an invalidation to authenticated workspace sockets.
- **Access control** — every workspace route loads the caller's membership. Composite foreign keys keep project, dependency and label references inside the workspace. The client uses the same roles to show relevant controls.
- **Operational visibility** — the dashboard computes open, complete, overdue, blocked and assigned work, project progress and eight rolling weekly completion buckets. Assignment and comment notifications retain read state. The activity feed survives issue deletion.
- **Navigation** — press **Ctrl/⌘ K** for search, **C** to create an issue, and **Alt + arrow keys** on a focused card to move or reorder it. On touchscreens, hold a card briefly before dragging. Swipe horizontally to reach more columns.

| Layer | Technology |
| --- | --- |
| Client | React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, dnd-kit, Lucide, Recharts |
| Server | Node.js 24, Express 5, REST, Socket.IO, Zod, bcryptjs, JWT, Helmet, Pino |
| Persistence | PostgreSQL 17, Prisma 6 and versioned SQL migrations |
| Quality | Node test runner, Playwright, ESLint, Prettier, Docker Compose, GitHub Actions |

## Architecture

```mermaid
flowchart LR
  Browser["React in browser"] -->|HTTPS JSON + cookie| API
  Browser <-->|WSS invalidation| Sockets
  subgraph Render["One Node process on Render"]
    Static["Vite production assets"]
    API["Express routes and authorization"]
    Sockets["Socket.IO rooms"]
    Services["Controllers and graph service"]
    API --> Services
    Services -->|after commit| Sockets
  end
  Static --> Browser
  Services -->|Prisma pool over TLS| DB[("PostgreSQL on Neon")]
```

One origin keeps the HTTP-only cookie first-party and lets WebSocket upgrades reach the same server. Vite proxies both paths during local development. The deployed app needs no local machine, tunnel or local database. The server takes its production origin from Render's external URL unless explicitly overridden.

## Data model

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : joins
  WORKSPACE ||--o{ MEMBERSHIP : grants
  WORKSPACE ||--o{ INVITATION : offers
  WORKSPACE ||--o{ PROJECT : contains
  WORKSPACE ||--o{ LABEL : defines
  PROJECT ||--o{ ISSUE : tracks
  USER ||--o{ ISSUE : reports
  USER o|--o{ ISSUE : assigned
  ISSUE ||--o{ ISSUE_LABEL : tagged
  LABEL ||--o{ ISSUE_LABEL : applied
  ISSUE ||--o{ DEPENDENCY : requires
  ISSUE ||--o{ DEPENDENCY : blocks
  ISSUE ||--o{ COMMENT : receives
  USER ||--o{ COMMENT : writes
  WORKSPACE ||--o{ ACTIVITY : records
  ISSUE o|--o{ ACTIVITY : concerns
  USER ||--o{ ACTIVITY : performs
  USER ||--o{ NOTIFICATION : receives
  WORKSPACE ||--o{ NOTIFICATION : scopes
  MEMBERSHIP {
    string workspaceId PK,FK
    string userId PK,FK
    enum role
  }
  ISSUE {
    string id PK
    string workspaceId FK
    string projectId FK
    string key
    enum status
    enum priority
    int position
    datetime completedAt
  }
  DEPENDENCY {
    string issueId PK,FK
    string blockerId PK,FK
    string workspaceId FK
  }
```

See [schema.prisma](prisma/schema.prisma) and the [migration history](prisma/migrations) for full columns, indexes and deletion policies.

## Run locally

Install Git, Node.js 24 with npm, and PostgreSQL 17. Create an empty database owned by a local development role. Use a dedicated database for tests. Keep hosted database URLs out of local development files.

```sh
git clone https://github.com/tanbirchauhan7-gif/DevTrack.git
cd DevTrack
npm ci
node -e "require('fs').copyFileSync('.env.example','.env',1)"
node -p "require('crypto').randomBytes(48).toString('hex')"
```

Set the generated value as `JWT_SECRET` in the private `.env`. Configure the database URL before running migrations.

| Variable | Use |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection URL with URL-encoded credentials. Use TLS for remote databases. |
| `JWT_SECRET` | Random signing secret, at least 32 characters. Generate a separate one for every environment. |
| `APP_ORIGIN` | Exact browser origin, locally `http://localhost:5173`, without a trailing slash. In production use HTTPS. |
| `PORT` | Local API port 5000. Render supplies its own port. |
| `POSTGRES_PASSWORD` | Compose only. Use a random alphanumeric password. |
| `NODE_ENV` | Defaults to development. Production enforces HTTPS cookies and serves compiled assets. |

```sh
npx prisma generate
npm run migrate
npm run seed
npm run dev
```

Open [localhost:5173](http://localhost:5173). The [API readiness check](http://localhost:5000/ready) verifies a database query. Ctrl+C stops development servers. The seed is repeatable and leaves existing workspaces intact.

**Windows launcher** — after configuration, use `devtrack.cmd start`, `devtrack.cmd status`, `devtrack.cmd stop` or `devtrack.cmd restart` from the repository directory. In PowerShell prefix these commands with `.\`. The launcher uses ports 5173 and 5000, runs migrations and seed, and records output in `.local/windows.log`. It can manage a preconfigured portable PostgreSQL cluster in `.local`. On fresh clones, start your own PostgreSQL service. Use `npm run dev` for automatic server reload while editing.

**Docker** — configure `POSTGRES_PASSWORD` and `JWT_SECRET` in `.env`, stop any other process using port 5173, then run `docker compose up --build -d`. Compose serves the compiled frontend and API together on localhost:5173. The database stays on the internal network. Use `docker compose logs -f app` and `docker compose down`. The named volume persists across restarts. Removing the volume deletes the database.

## API

The base path is `/api`. Send JSON. Browser writes require the configured Origin and `X-DevTrack: 1`. Sign-in sets an HTTP-only cookie. Errors return a message with a corresponding HTTP status. Workspace routes below use **W** for `/api/workspaces/:wid` and **I** for `W/issues/:id`. Use internal IDs in paths and readable keys in searches.

| Method and path | Purpose and main inputs |
| --- | --- |
| POST /api/register, /api/login, /api/logout | Register with name, email and password. Log in with email and password. Logout clears the cookie. |
| GET, PATCH /api/me | Read session, workspace roles and invites. Change display name. |
| POST /api/workspaces | Create a named workspace as owner. Demo users are restricted. |
| POST /api/invitations/:id/accept | Accept an unexpired invitation matching the signed-in address. |
| GET, PATCH W | Members, labels and project totals. Admins can rename the workspace. |
| POST W/invitations, DELETE W/invitations/:id | Invite a registered email with a role or revoke an invitation. |
| PATCH W/members/:id | Change a member's role. Owner controls admin grants. |
| POST W/projects, PATCH W/projects/:id | Name, description, deadline and archive state. |
| GET, POST W/issues | Filter issues or create with title and projectId. Optional description, status, priority, assigneeId, labels, due and estimate in hours. |
| GET, PATCH, DELETE I | Read details and history, change fields or delete. |
| PATCH I/move | Set status and beforeId. Use null to append. |
| POST I/comments | Add a plain-text body and notify participants. |
| POST I/dependencies, DELETE I/dependencies/:blocker | Add blockerId or remove a link. Cycles return HTTP 409. |
| GET W/order | Return a topological ordering of workspace issues. |
| GET W/overview, W/activity, W/notifications | Metrics, latest activity and personal notifications. |
| PATCH W/notifications/:id | Mark one as read or use all as the ID. |
| GET /health, /ready | Process health with the deployed commit on Render, and database readiness. |

List parameters include `q`, `projectId`, `assigneeId`, `status`, `priority`, `labelId`, `due` (overdue, today, week or none), `sort` (createdAt, priority, due or position) and `page` from 1. Lists return 30 results per page. `board=1` returns all matches ordered by position. Dates use UTC. Archived projects are excluded by default and accessible through an explicit project filter.

Viewers can read and manage their notification state. Members can create projects and manage issues, comments and dependencies. Admins can also edit or archive projects, invite members and manage non-admin roles. The owner can grant admin access. Each project inherits workspace membership.

## Verification

```sh
npm run lint
npm run build
npm test
npm run e2e
npm audit
```

The production build type-checks the entire project, compiles the Node server and bundles the client. Tests use a migrated, seeded local database. API tests create isolated records and clean up by ID. Playwright uses installed Chrome locally and Chromium in CI. For Linux without Chrome use `npx playwright install --with-deps chromium` and run the tests with `CI=true`. Browser tests open disposable demo sessions. The [workflow](.github/workflows/ci.yml) provisions PostgreSQL and runs the build, lint and tests on pushes and pull requests.

## Hosting and updates

The [live service](https://devtrack-orbit.onrender.com) uses Render Free and Neon Free in Singapore. Render serves the React build, REST endpoints and Socket.IO together. Neon stores persistent records. Prisma uses a small connection pool on a direct TLS connection. This keeps PostgreSQL session semantics available to migrations.

For another deployment, provision PostgreSQL, create a free Render Node web service from the repository, and follow [render.yaml](render.yaml). Set the private database URL in Render and generate the signing secret there. Use Node 24, production mode, `/health` for health checks, and a database URL with `sslmode=require&connection_limit=5&connect_timeout=20&pool_timeout=20`. Use an HTTPS `APP_ORIGIN` if the platform does not set `RENDER_EXTERNAL_URL`. Never prefix secrets with `VITE_`.

- Build with `npm ci --include=dev && npx prisma generate && npm run build`.
- Start with `npm run migrate && npm run seed && npm start`. Only committed migrations are applied.
- For a schema change run `npx prisma migrate dev --name describe_change` against a development database. Review the SQL and commit the migration alongside the code. Use backwards-compatible changes and back up persistent data before destructive changes.

### Release a change

1. Push a feature branch, review the pull request and merge it into `main`. [DevTrack CI](https://github.com/tanbirchauhan7-gif/DevTrack/actions/workflows/ci.yml) runs again on the new `main` commit.
2. Render follows `main` through its GitHub integration with [After CI Checks Pass](https://render.com/docs/deploys#configuring-auto-deploys) enabled. A failed check blocks automatic deployment. Fix the failure and push the correction. No manual deploy or deploy hook is needed.
3. When Render reports **Live**, compare the `commit` in [health](https://devtrack-orbit.onrender.com/health) with the full GitHub commit SHA. Check [database readiness](https://devtrack-orbit.onrender.com/ready), sign in and move a card with two tabs open.
4. To undo a faulty release, use `git revert` and merge the revert through the same workflow. Schema changes may need a separate corrective migration.

### Free hosting limits

- [Render Free](https://render.com/docs/free) shares 750 instance hours per workspace per calendar month. Idle web services sleep after 15 minutes. Cold starts can take around a minute. Filesystem changes are temporary. The instance has limited CPU and memory, no persistent disk, no horizontal scaling and no uptime guarantee. Restarts disconnect sockets. Heavy external traffic can trigger suspension.
- [Render usage](https://render.com/pricing) also counts outbound transfer and build minutes across the workspace. Without a payment method, reaching the limits can suspend services or disable builds until reset. Keep paid upgrades off, avoid adding a billing method and monitor shared usage to stay within the free allowance.
- [Neon Free](https://neon.com/docs/introduction/plans) includes 100 compute-unit hours per project per month, 1 GB database storage per project, 5 GB monthly public transfer per project and limited restore history up to six hours. Compute scales to zero after five idle minutes. Database wake-up can delay the first query. Quotas can interrupt availability. Keep separate backups of important data.
- [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) uses standard hosted runners for this public repository. Larger runners, private repository quotas and paid add-ons are outside this setup. Provider terms and limits may change.

## Trade-offs and next steps

This single-process architecture favors clarity for small teams. Workspace writes serialize, board queries load all matches, and text contains searches can scan issues. Rate limiting is process-local. Presence and live invalidation would need a shared adapter when scaling beyond one server. Activity and notifications show the latest 100 entries. Completion trends count the latest completion of currently done issues. Reopening removes a completion from that chart.

Email verification, password recovery, outbound email, attachments, ownership transfer and project-specific membership are outside this version. JWT logout clears the browser cookie. Immediate server-side revocation would require additional session state. Next improvements would be verified invitations, server-side session revocation and cursor-based history pagination.

## License

[MIT](LICENSE) · Copyright 2026 Tanbir Chauhan. Inter and Lucide retain their [font](public/Inter-OFL.txt) and [icon](public/Lucide-LICENSE.txt) notices. The production bundle includes a generated third-party license report.
