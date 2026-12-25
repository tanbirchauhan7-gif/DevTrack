import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, cache, ApiError } from './api'
import { Auth } from './Auth'
import { Failure, Startup } from './ui'
import { Shell } from './Shell'
import type { Session } from '../shared/model'
import '@fontsource-variable/inter/index.css'
import './style.css'
document.documentElement.dataset.theme = localStorage.theme || 'light'
function App() {
  const session = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        const result = await api<Session>('/me')
        return result.user ? result : null
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null
        throw err
      }
    },
    refetchInterval: 60000,
  })
  const [selected, set] = useState(localStorage.workspace)
  if (session.error)
    return (
      <div className="empty">
        <Failure error={session.error} />
        <button onClick={() => session.refetch()}>Retry</button>
      </div>
    )
  if (session.isLoading) return <Startup />
  if (!session.data) return <Auth />
  const workspace = session.data.workspaces.find((w) => w.id === selected) || session.data.workspaces[0]
  return (
    <Shell
      key={workspace.id}
      me={session.data}
      workspace={workspace}
      change={(id) => {
        localStorage.workspace = id
        set(id)
      }}
    />
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
)
