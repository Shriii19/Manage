import { useState, type FormEvent } from 'react'
import { errorMessage } from '../lib/api.ts'
import { authClient } from '../lib/auth-client.ts'
import { Icon } from '../components/Icon.tsx'
import './auth.css'

const titles = {
  'sign-in': 'Welcome back',
  'sign-up': 'Create your account',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
  verify: 'Verify your email',
}
type Mode = keyof typeof titles
const actions = {
  'sign-in': 'Sign in',
  'sign-up': 'Create account',
  forgot: 'Send reset code',
  reset: 'Update password',
  verify: 'Verify email',
}

export function AuthPage() {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const signIn = mode === 'sign-in',
    register = mode === 'sign-up'
  const needsCode = mode === 'reset' || mode === 'verify'
  function change(next: Mode, message = '') {
    setMode(next)
    setError('')
    setNotice(message)
    setPassword('')
    setOtp('')
    setVisible(false)
  }
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }
  function check(result: { error?: { message?: string } | null }) {
    if (result.error) throw new Error(result.error.message || 'Please try again.')
  }
  const address = email.trim()
  async function sendCode(type: 'verify' | 'reset') {
    if (!address) {
      setError('Enter your email address first.')
      return
    }
    if (type === 'verify')
      check(await authClient.emailOtp.sendVerificationOtp({ email: address, type: 'email-verification' }))
    else check(await authClient.emailOtp.requestPasswordReset({ email: address }))
    change(type, 'Check your inbox for a verification code.')
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (register) {
        if (!name.trim()) throw new Error('Enter your full name.')
        const result = await authClient.signUp.email({ name: name.trim(), email: address, password })
        check(result)
        if (!result.data?.token)
          change('verify', 'Check your inbox. Enter the code below or follow the verification link.')
      } else if (signIn) check(await authClient.signIn.email({ email: address, password }))
      else if (mode === 'forgot') await sendCode('reset')
      else if (mode === 'reset') {
        check(await authClient.emailOtp.resetPassword({ email: address, otp: otp.trim(), password }))
        change('sign-in', 'Password updated. Sign in with your new password.')
      } else {
        check(await authClient.emailOtp.verifyEmail({ email: address, otp: otp.trim() }))
        change('sign-in', 'Email verified. You can sign in.')
      }
    })
  }
  return (
    <main className="auth-screen">
      <div className="auth-layout">
        <aside className="auth-intro">
          <div className="app-brand">
            <span className="brand-mark" aria-hidden="true">
              m.
            </span>
            <strong>manage.</strong>
          </div>
          <p className="hero-title">Keep your team on the same page.</p>
          <p>Assign work, track deadlines and see what needs attention.</p>
        </aside>
        <section className="panel auth-panel">
          <h1>{titles[mode]}</h1>
          {(register || signIn) && (
            <>
              <button
                className="btn btn-secondary"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () =>
                    check(
                      await authClient.signIn.social({
                        provider: 'google',
                        callbackURL:
                          window.location.origin +
                          '/' +
                          (/^#invite=[a-f0-9-]{36}$/i.test(location.hash) ? location.hash : ''),
                      }),
                    ),
                  )
                }
              >
                <GoogleIcon /> Continue with Google
              </button>
              <div className="auth-divider">or use email</div>
            </>
          )}
          <form className="form" onSubmit={submit} onChange={() => setError('')}>
            {register && (
              <label className="field">
                Full name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  required
                  disabled={busy}
                />
              </label>
            )}
            <label className="field">
              Email
              <input
                value={email}
                type="email"
                placeholder="you@company.com"
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                disabled={busy}
              />
            </label>
            {needsCode && (
              <label className="field">
                Verification code
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  disabled={busy}
                />
              </label>
            )}
            {(register || signIn || mode === 'reset') && (
              <div className="field">
                <label htmlFor="password">{mode === 'reset' ? 'New password' : 'Password'}</label>
                <div className="password-field">
                  <input
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={visible ? 'text' : 'password'}
                    required
                    disabled={busy}
                    minLength={signIn ? undefined : 8}
                    maxLength={128}
                    autoComplete={signIn ? 'current-password' : 'new-password'}
                    placeholder={signIn ? '' : 'At least 8 characters'}
                  />
                  <button
                    className="icon-button password-toggle"
                    type="button"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    aria-pressed={visible}
                    disabled={busy}
                    onClick={() => setVisible(!visible)}
                  >
                    <Icon name={visible ? 'eyeOff' : 'eye'} />
                  </button>
                </div>
              </div>
            )}
            {signIn && (
              <button type="button" disabled={busy} className="text-button" onClick={() => change('forgot')}>
                Forgot password?
              </button>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="notice">
                {notice}
              </p>
            )}
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Please wait…' : actions[mode]}
            </button>
          </form>
          <div className="auth-switch">
            {signIn ? (
              <button className="text-button" disabled={busy} onClick={() => change('sign-up')}>
                Create an account
              </button>
            ) : (
              <button className="text-button" disabled={busy} onClick={() => change('sign-in')}>
                Back to sign in
              </button>
            )}
            {(needsCode || signIn) && (
              <button
                className="text-button"
                disabled={busy}
                onClick={() => void run(() => sendCode(mode === 'reset' ? 'reset' : 'verify'))}
              >
                {signIn ? 'Verify email' : 'Resend code'}
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  )
}
