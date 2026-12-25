import { useState, useEffect } from 'react'
import { demo } from '../shared/model'
import { Brand, Submit, Failure, Startup } from './ui'
import { useSave } from './api'
export function Auth() {
  const [register, set] = useState(false)
  const save = useSave()
  useEffect(() => {
    document.title = (register ? 'Create account' : 'Sign in') + ' · DevTrack'
  }, [register])
  if (save.isPending)
    return (
      <Startup
        message={
          register
            ? 'Creating your account…'
            : save.variables.body === demo
              ? 'Preparing your demo workspace…'
              : 'Signing in…'
        }
      />
    )
  return (
    <main className="auth grid place-items-center min-h-dvh">
      <section>
        <Brand />
        <h1>{register ? 'Create your account' : 'Sign in to DevTrack'}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({
              path: register ? '/register' : '/login',
              body: Object.fromEntries(new FormData(e.currentTarget)),
            })
          }}
        >
          {register && (
            <label>
              Full name
              <input name="name" required minLength={2} maxLength={70} />
            </label>
          )}
          <label>
            Email
            <input type="email" autoComplete="email" name="email" required />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              required
              minLength={8}
              placeholder="At least 8 characters"
            />
          </label>
          <Failure error={save.error} />
          <Submit saving={save.isPending}>{register ? 'Create account' : 'Sign in'}</Submit>
          {!register && (
            <button
              type="button"
              className="outline-btn"
              disabled={save.isPending}
              onClick={() => save.mutate({ path: '/login', body: demo })}
            >
              Explore demo workspace
            </button>
          )}
        </form>
        <button
          className="link"
          onClick={() => {
            save.reset()
            set(!register)
          }}
        >
          {register ? 'Already registered? Sign in' : 'Create an account'}
        </button>
      </section>
    </main>
  )
}
