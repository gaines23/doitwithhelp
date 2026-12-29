import { Component, lazy, Suspense } from 'react'
import { Route, Routes, useLocation, useParams } from 'react-router';
import { Spinner } from './ui/ui.jsx';
import { useAuth } from './auth/useAuth.js';
import { GuestOnly } from './auth/GuestOnly.jsx';
import { RequireAuth } from './auth/RequireAuth.jsx';
// Not lazy: if loading a page's code fails, loading this one lazily could fail too.
import ErrorPage from './pages/Error.jsx';

// Shows ErrorPage when anything below it throws while rendering, including a
// lazy page whose code fails to load. React only supports this as a class.
// resetKey clears the error when it changes, so navigating away recovers.
class ErrorBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error, info) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.error ? <ErrorPage /> : this.props.children;
  }
}

const Layout = lazy(() => import('./pages/Layout/Layout.jsx'));
const Home = lazy(() => import('./pages/Home.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Health = lazy(() => import('./pages/Health.jsx'));
const Editor = lazy(() => import('./pages/Editor/EditorLayout.jsx'));
const NewDesign = lazy(() => import('./pages/NewDesign.jsx'));
const ShoppingList = lazy(() => import('./pages/ShoppingList.jsx'));
const CutPlan = lazy(() => import('./pages/CutPlan.jsx'));
const Instructions = lazy(() => import('./pages/Instructions.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

// Opening another design from the side menu changes only :id, so the same Editor would stay
// mounted with the last design's state. A key per id starts it fresh: the last design saves
// its pending edit on unmount, and its inputs and load error don't carry over.
function KeyedEditor() {
  const { id } = useParams();
  return <Editor key={id} />;
}

// The same for a page that only reads a design: a key per id, so going from one design's
// list to another's never shows the last design's list, its not-found page or its error.
function Keyed({ page: Page }) {
  const { id } = useParams();
  return <Page key={id} />;
}

export default function App() {
  const { login, signupEnabled } = useAuth();
  const location = useLocation();

  return (
    <ErrorBoundary resetKey={location.pathname}>
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login onSubmit={login} signupEnabled={signupEnabled} />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Home/>} />
            <Route path="/designs/new" element={<NewDesign />} />
            <Route path="/designs/:id" element={<KeyedEditor />}/>
            <Route path="/designs/:id/shopping-list" element={<Keyed page={ShoppingList} />} />
            <Route path="/designs/:id/cut-list" element={<Keyed page={CutPlan} />} />
            <Route path="/designs/:id/instructions" element={<Keyed page={Instructions} />} />
          </Route>
        </Route>
        <Route path="/health" element={<Health />} />
        <Route path="*" element={<NotFound/>} />
      </Routes>
    </Suspense>
    </ErrorBoundary>
  )
  
}