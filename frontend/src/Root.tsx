import { lazy,Suspense } from 'react'
import { AuthPage } from './auth/AuthPage.tsx'
import { UserBar } from './auth/UserBar.tsx'
import { authClient } from './lib/auth-client.ts'
import './auth/auth.css'
const App=lazy(()=>import('./App.tsx'))
const loading=<div className="auth-loading" role="status">Opening workspace…</div>

export function Root() {
 const session=authClient.useSession()
 if(session.isPending)return loading
 if(!session.data){
   if(session.error && session.error.status!==401) return <main className="state-panel"><h2>Sign-in service unavailable</h2><p>Please check your connection and try again.</p><button className="btn btn-primary" onClick={()=>session.refetch()}>Retry connection</button></main>
   if(import.meta.env.DEV && import.meta.env.MODE==='preview')return <main className="state-panel"><h1>Local preview</h1><a className="btn btn-primary" href="/preview/start">Reopen sample workspace</a></main>
   return <AuthPage/>
 }
 return <Suspense fallback={loading}><UserBar user={session.data.user}/><App key={session.data.user.id} userId={session.data.user.id}/></Suspense>
}
