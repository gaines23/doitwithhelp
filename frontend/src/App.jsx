import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router';

const Login = lazy(() => import('./pages/Login.jsx'));
const Health = lazy(() => import('./pages/Health.jsx'));


export default function App() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <Routes>
        <Route path="/login" element={<Login onSubmit={async () => {}} />} />
        <Route path="/health" element={<Health />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  )
  
}

