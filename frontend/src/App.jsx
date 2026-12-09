import { Suspense, lazy } from 'react'
import { WorkspaceProvider } from './lib/store'
import { usePath } from './lib/router'

const Landing = lazy(() => import('./landing/Landing'))
const Shell = lazy(() => import('./shell/Shell'))

export default function App() {
  const path = usePath()
  return (
    <WorkspaceProvider>
      <Suspense fallback={<div className="boot" aria-hidden="true" />}>
        {path === '/' ? <Landing /> : <Shell path={path} />}
      </Suspense>
    </WorkspaceProvider>
  )
}
