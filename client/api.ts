import { useEffect, useState, createContext, useContext } from 'react'
import { QueryClient, useMutation } from '@tanstack/react-query'
import type { Session, Space, Status, Issue } from '../shared/model'
export const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 15000 } } })
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-DevTrack': '1' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    if (response.status === 401 && !['/me', '/login'].includes(url))
      cache.invalidateQueries({ queryKey: ['me'] })
    throw new ApiError(data?.message || 'Cannot reach DevTrack. Try again.', response.status)
  }
  return data
}
export const refresh = () => cache.invalidateQueries()
export function useSave<T = unknown>(onSuccess?: (result: T) => void) {
  return useMutation({
    mutationFn: ({ path, body, method = 'POST' }: { path: string; body?: unknown; method?: string }) =>
      api<T>(path, method, body),
    onSuccess: (value) => {
      onSuccess?.(value)
      return refresh()
    },
  })
}
export function useDebounce(value: string) {
  const [term, set] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => set(value), 250)
    return () => clearTimeout(id)
  }, [value])
  return term
}
export type CreateOptions = { status?: Status; projectId?: string; issue?: Issue }
export type WorkspaceContext = Space & {
  me: Session
  workspace: Session['workspaces'][number]
  base: string
  write: boolean
  admin: boolean
  edit: (options: CreateOptions) => void
  open: (id: string) => void
}
export const Workspace = createContext<WorkspaceContext>(null!)
export const useSpace = () => useContext(Workspace)
