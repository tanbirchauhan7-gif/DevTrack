# DevTrack interview guide

## Start with a real workflow

Open the [demo](https://devtrack-orbit.onrender.com), duplicate the board tab, move DEV-105 and refresh. Explain which parts of the application make those three actions work. The drag updates the screen immediately. A transaction saves the order. A socket tells the other tab to refetch. A reload reads the committed state.

For a second example, open DEV-110. DEV-117 must finish before DEV-110, which in turn precedes DEV-115. Adding DEV-115 as a prerequisite of DEV-110 would make each wait for the other. DevTrack detects this before inserting the relationship. The interview topic here is how to protect a rule across several rows, even under simultaneous writes.

## Reading map

Read one row at a time and keep the app open. Follow imports when a name is unfamiliar.

| Source | What to look for |
| --- | --- |
| [package.json](package.json), [vite.config.ts](vite.config.ts) | npm commands, local proxies and production asset output |
| [shared/model.ts](shared/model.ts) | Display names, API response types, default labels and the public demo |
| [client/main.tsx](client/main.tsx), [Auth.tsx](client/Auth.tsx) | React root, session lookup, account forms and startup progress |
| [client/Shell.tsx](client/Shell.tsx) | Routes, current workspace, navigation, hotkeys, app-wide dialogs |
| [client/api.ts](client/api.ts) | Fetch wrapper, query cache, mutation helper, debouncing and shared workspace context |
| [client/ui.tsx](client/ui.tsx), [style.css](client/style.css), [public](public) | Dialogs, status symbols, theme tokens, responsive layout and brand mark |
| [client/Management.tsx](client/Management.tsx) | Projects, team, invitation forms, role controls and settings |
| [client/Issues.tsx](client/Issues.tsx), [Detail.tsx](client/Detail.tsx) | URL filters, list rows, issue editor, properties, dependency arrows and comments |
| [client/Board.tsx](client/Board.tsx) | Drag sensors, drop targets, keyboard controls, optimistic mutation and rollback |
| [client/Live.tsx](client/Live.tsx), [Overview.tsx](client/Overview.tsx) | Reconnection, notifications, feeds and charts |
| [server/main.ts](server/main.ts), [app.ts](server/app.ts), [config.ts](server/config.ts) | Listen on a port, configure environment, connect Prisma, serve React, handle shutdown |
| [server/routes.ts](server/routes.ts), [middleware.ts](server/middleware.ts) | Endpoint map, roles, authentication, transaction boundaries and error handling |
| [server/controllers](server/controllers) | Inputs, database queries, responses and operation-specific rules |
| [server/services](server/services) | Graph algorithms, socket authentication and disposable demo generation |
| [prisma/schema.prisma](prisma/schema.prisma), [migrations](prisma/migrations), [seed.ts](prisma/seed.ts) | Tables, SQL history and initial data |
| [tests](tests), [.github/workflows](.github/workflows) | Local checks and independent verification in CI |
| [scripts/windows.mjs](scripts/windows.mjs), [Dockerfile](Dockerfile), [compose.yaml](compose.yaml), [render.yaml](render.yaml) | Windows process lifecycle, container setup and cloud deployment |

## How the pieces work together

### Browser and API

React renders components from state. The router chooses the page using the URL. A context provides the current workspace, member list and functions for opening issue dialogs. Local state tracks short-lived choices such as which dialog is open. TanStack Query holds copies of server data. Its query key identifies what was requested. Changing a filter changes the URL and therefore the cache entry.

Try a priority filter. The browser asks for `GET /api/workspaces/:wid/issues?priority=HIGH`. Express matches the route, authenticates the session and checks membership. Zod accepts only supported values. Prisma builds a parameterized query. The JSON response includes the matching issues and the total. TanStack Query updates React. A search term waits 250 ms after typing so the server receives fewer partial searches.

REST organizes paths around resources. GET reads. POST creates a record or performs an action such as accepting an invitation. PATCH changes selected fields. DELETE removes a record. See the [API table](README.md#api) for the full map. The application uses 400 for invalid input, 401 for missing authentication, 403 for denied access, 404 for absent records, 409 for conflicts and 429 for rate limits.

### Authentication and permissions

[auth.ts](server/controllers/auth.ts) checks input, hashes the password with bcrypt at cost 12 and creates the user, workspace and owner membership together. Login compares the password with the stored hash. A signed JWT containing the user ID expires in seven days for regular users. The browser sends it in an HTTP-only cookie. Production adds Secure. SameSite is Lax. Logout clears that cookie. Expired sessions return to sign-in.

The server validates a write's Origin and custom header. CORS admits the configured browser origin. React renders user text as text. Helmet sets protective headers. Zod bounds strings and restricts enum values. The raw SQL lock uses a parameterized tagged template. Pino logs paths and status codes without request bodies or cookies. Include only public fields when returning a user.

Authorization is checked on each workspace request. A signed user ID tells the server who is calling. A Membership row says what the caller may do here. A person can be an owner in one workspace and a viewer in another. Viewers can read and mark their own notifications read. Members can also manage issues and create projects. Admins manage projects, invites and ordinary member roles. The owner controls admins. Ownership transfer is deliberately omitted.

The demo login checks the public sample password and creates an independent one-day workspace with a synthetic member account. Each demo sign-in has a distinct ID. The template remains private. IP-based limits apply to authentication, registration, writes and general traffic. Demo creation also checks a global active-workspace ceiling inside a transaction. Rate limits in memory reset on a restart. They reduce abuse but cannot prevent every distributed attack.

### Data and indexes

A primary key identifies one row. A foreign key links a row to another table. A unique constraint forbids repeated values or value pairs. Workspace plus user uniquely identifies a membership. Workspace plus readable key identifies a ticket. A workspace counter increments in the same transaction as the issue insert. Database IDs provide stable internal references even when a title changes.

One project owns many issues. The assignee can be absent. The reporter identifies the creator. IssueLabel represents many-to-many tagging. Dependency connects two issues through a blocker ID and a dependent ID. Composite references include workspace ID, which prevents a link across workspaces. Deleting an issue cascades to comments, label links and dependency edges. Activity keeps a text snapshot and its issue reference becomes null.

The index on workspace, status and position helps retrieve ordered lanes. Workspace plus assignee helps My issues. Due date, priority and creation time indexes support other filters. An index uses space and adds write cost. The planner may still prefer a scan for small tables or substring searches. Inspect plans before adding more indexes.

### Board movement and live updates

1. dnd-kit identifies the dragged card and the drop target. The pointer's position decides whether to insert above or below a sibling. Empty columns are valid targets.
2. The client sends the new status and the ID of the card that should follow this one. A null ID means append. Sending an ID makes a filtered board less dependent on hidden indexes.
3. Before sending, the mutation cancels stale reads, saves the previous page and inserts the moved card into a new array. This is an optimistic update.
4. [board.ts](server/controllers/board.ts) validates the destination, numbers displaced siblings, updates the issue and records activity in one transaction. A missing destination sibling produces a conflict.
5. If saving fails the old page is restored. On settlement, active queries refetch. The database resolves differences between clients.
6. The socket middleware verifies the JWT and membership before joining one workspace room. After commit, the server sends a small changed event. The client refetches authorized data. Reconnection also refetches. Notification rows persist even when a recipient is offline.

A column with k siblings takes O(k) time and temporary memory to reorder, with up to O(k) updates. Sparse ranks could reduce the write cost. They also need a strategy for ties and occasional renumbering.

### Graph walkthrough

In [graph.ts](server/services/graph.ts) each vertex is an issue. An arrow A → B means A must finish before B. An adjacency list maps each vertex to its outgoing neighbors. Include vertices with no edges so unrelated tasks still appear in the order.

```text
Database design → Backend API → Frontend integration → Testing
                       └──────→ API documentation
```

DFS starts with an unvisited vertex, marks it gray and pushes a frame containing its ID and next neighbor index. A gray neighbor is still on the active path. Following that edge would loop, so the candidate graph is invalid. A black neighbor has already finished. When all neighbors have been processed, mark the vertex black and append it to the finished array. Reverse this array to put prerequisites before dependents. Repeat for every unvisited component.

A and B may have several legal relative positions when neither depends on the other. Topological sorting finds one feasible order. It does not estimate durations or optimize a schedule. A blocked issue is open and has at least one directly connected unfinished prerequisite. Blocking is shown as information. The user can still change a status while resolving an exceptional workflow.

| Operation | Time | Additional space |
| --- | --- | --- |
| Build adjacency lists for V issues and E links | O(V + E) | O(V + E) |
| Iterative DFS, cycle check and reverse finishing order | O(V + E) | O(V) besides the graph |
| Check one task with d prerequisites | O(d) worst case | O(1) |
| Check every task once with its incoming links | O(V + E) | O(1) besides inputs and results |

Consider two users adding A → B and B → A simultaneously. Each edge alone would pass. The [scoped middleware](server/middleware.ts) locks the same workspace row with SELECT FOR UPDATE before either writer reads the graph. Under Read Committed, the waiting writer's next query sees the first committed edge. The second validation then fails with 409. A rollback releases the lock without saving changes. Independent workspaces use separate rows.

### Analytics, tests and deployment

[overview.ts](server/controllers/overview.ts) excludes archived projects. Open means any state other than Done. Overdue means an open issue due before today in UTC. The personal count covers open assigned issues. Project progress divides done by total and handles an empty project. Weekly counts use eight consecutive seven-day intervals ending today. They measure current completions, so reopening a task changes the chart.

Read [graph.test.ts](tests/graph.test.ts) first. It needs no database. [api.test.ts](tests/api.test.ts) runs a real HTTP server on an ephemeral port and checks a PostgreSQL database, including concurrent graph writes and socket events. The Playwright specs operate the browser. One deliberately returns a 409 for a move and checks the original card reappears. A mobile test navigates each page and compares content width with its viewport.

GitHub Actions uses a disposable PostgreSQL service. Render builds React and compiles the API. Startup applies pending migrations, checks the demo template and starts the Node process. Neon holds the persistent records. See [hosting and updates](README.md#hosting-and-updates) for the exact commands and free-tier constraints.

## Interview questions

1. **What makes DevTrack more than CRUD?** A save can affect another user's board, an ordered column, notifications and a graph invariant. The interesting work is coordinating these changes safely.
2. **Why a modular monolith?** One deployment keeps transactions local. Separate controllers and services still give each feature a clear home.
3. **What does TypeScript guarantee?** It checks code during development. Zod validates runtime requests that arrive from outside the program.
4. **Where does a page get its data?** The router chooses the component. A query hook calls the API using a key that includes the workspace and relevant filters.
5. **Why put filters in the URL?** Switching between list and board can carry the same selection. Reloading also preserves it.
6. **Why debounce search?** A short delay combines rapid keystrokes into fewer requests.
7. **Why paginate the list?** A bounded page limits the number of records transferred and rendered. The board currently fetches every matching card.
8. **Why hash passwords?** Login can compare a supplied password with a salted hash without storing recoverable passwords.
9. **What is inside a JWT?** Signed claims include the subject and expiration. Its contents can be read, so secrets do not belong in the payload.
10. **Why use HTTP-only cookies?** Browser scripts cannot directly read the session value. XSS defenses still matter because scripts could issue requests.
11. **How does the app handle CSRF?** Writes require the expected origin and a custom header. SameSite cookies and restricted CORS provide additional layers.
12. **Why query membership for each request?** A role change should affect the next server operation even if the session token is older.
13. **Can a viewer bypass disabled buttons?** They can send requests manually. The server independently rejects writes outside their role.
14. **How is a foreign project rejected?** Lookup includes the current workspace. A composite foreign key also enforces that association in PostgreSQL.
15. **Why separate internal IDs from DEV keys?** People can discuss compact keys while relationships use stable IDs. The same readable key can exist in another workspace.
16. **What is a transaction?** It groups database changes so they either commit together or roll back together.
17. **Why use a join table for labels?** Each issue can have several labels and each label can apply to many issues. A composite key prevents duplicate pairs.
18. **What happens when an issue is deleted?** Dependent links and comments disappear. Activity retains the historical text.
19. **When might an index fail to help?** An arbitrary substring can occur anywhere in a title. A normal ordered index may still require scanning rows.
20. **Why model dependencies as a directed graph?** A prerequisite has a direction. A can block B without B blocking A.
21. **Why choose adjacency lists?** Memory grows with actual edges and vertices. A full matrix needs a slot for every possible pair.
22. **Why do we need gray and black states?** Reaching an active ancestor is a cycle. Two branches reaching an already finished task can be perfectly valid.
23. **Why iterative DFS?** Explicit frames avoid deep recursive calls overflowing the JavaScript call stack.
24. **Why reverse the finished array?** DFS finishes descendants first. Reversal places each prerequisite before its outgoing dependents.
25. **How are disconnected tasks handled?** The outer loop starts another traversal for each unvisited component.
26. **Can two individually valid writes create a cycle?** Yes. The workspace lock makes the second check observe the first commit.
27. **What is the cost of this lock?** Writers in the same workspace wait their turn. Finer locking is a possible improvement after measuring contention.
28. **What does an optimistic move save?** A snapshot of the previous cached page. A failure restores that snapshot before reconciliation.
29. **Why broadcast after commit?** Otherwise a fast listener could refetch before the new values become visible.
30. **How does the server prevent unauthorized socket subscriptions?** It checks the signed cookie and a membership row before assigning the room. The client cannot freely join other rooms.
31. **What happens when a user goes offline?** The client shows a connection warning, retries and refetches. Persisted notifications remain available. There is no offline write queue.
32. **Why can the completion chart change historically?** It uses the latest completion date of currently completed issues. A history of all transitions would require event-based aggregation.
33. **How do you verify persistence?** Wait for the move response, reload the page and locate the card in the expected column.
34. **Why host React and Express together?** A single HTTPS origin simplifies the cookie policy, socket handshake and routing.
35. **How would you scale this design?** Measure query plans first, paginate large boards, move summary calculations into SQL and add shared rate-limit storage and a Socket.IO adapter for multiple servers.
36. **What would you change before storing sensitive customer data?** Add verified identities, revocable sessions, tested backups, tighter audit controls, monitoring and a hosting plan with suitable reliability commitments.

## Practice exercise

Create two issues and link them. Predict the API response to the opposite link, then inspect the Network panel and the graph test that covers it. Finally explain which operation belongs in the browser, which belongs on the server and which invariant the database protects.

