import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router';
import { Spinner } from './ui/ui.jsx';
import { useAuth } from './auth/useAuth.js';
import { GuestOnly } from './auth/GuestOnly.jsx';
import { RequireAuth } from './auth/RequireAuth.jsx';

const Layout = lazy(() => import('./pages/Layout/Layout.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Health = lazy(() => import('./pages/Health.jsx'));
const Designs = lazy(() => import('./pages/Designs.jsx'));
const Editor = lazy(() => import('./pages/Editor.jsx'));

export default function App() {
  const { login, signupEnabled } = useAuth();

  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login onSubmit={login} signupEnabled={signupEnabled} />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Designs />} />
            <Route path="/designs/:id" element={<Editor />}/>
          </Route>
        </Route>
        <Route path="/health" element={<Health />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
  
}

