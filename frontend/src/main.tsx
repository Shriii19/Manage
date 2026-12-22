import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'

const authUrl=import.meta.env.VITE_NEON_AUTH_URL?.trim()
const configured=Boolean(authUrl&&/^https?:\/\//.test(authUrl)&&!authUrl.includes('ep-xxx')&&URL.canParse(authUrl))
export const Workspace=lazy(()=>import('./Root.tsx').then(({Root})=>({default:Root})))
createRoot(document.getElementById('root')!).render(
<StrictMode>
  {configured?<Suspense fallback={<div className="state-panel" role="status">Opening Manage…</div>}><Workspace/></Suspense>:
    <main className="state-panel"><div className="panel setup"><p className="kicker">Manage</p><h1>Workspace setup needed</h1>
      <p>The sign-in service hasn’t been configured for this build.</p>
      <p>Set <code>VITE_NEON_AUTH_URL</code> in <code>frontend/.env</code>, run <code>npm run check:setup</code> and restart or rebuild the app.</p>
      <p>For a temporary local workspace, run <code>npm run dev:local</code> in the project folder.</p>
    </div></main>}
</StrictMode>)
