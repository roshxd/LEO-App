import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './lib/context.jsx';
import AppShell from './components/AppShell.jsx';
import Lion from './components/Lion.jsx';
import SignIn from './pages/SignIn.jsx';
import Children from './pages/Children.jsx';
import Assessment from './pages/Assessment.jsx';
import Result from './pages/Result.jsx';
import Assessments from './pages/Assessments.jsx';
import Practice from './pages/Practice.jsx';
import Game from './pages/Game.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Settings from './pages/Settings.jsx';

// HashRouter when built as a single file preview (VITE_HASH_ROUTER=1)
const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter;

function Loading() {
  return (
    <div className="h-full grid place-items-center">
      <div className="flex flex-col items-center gap-3 text-ink-soft font-bold">
        <Lion size={72} className="animate-floaty" />
        Loading LEO…
      </div>
    </div>
  );
}

function RequireAuth({ children }) {
  const { user } = useApp();
  const location = useLocation();
  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  return children;
}

function Home() {
  const { user } = useApp();
  if (user === undefined) return <Loading />;
  return <Navigate to={user ? '/dashboard' : '/signin'} replace />;
}

export default function App() {
  return (
    <AppProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/signin" element={<SignIn />} />
          <Route element={<RequireAuth><AppShell /></RequireAuth>}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/children" element={<Children />} />
            <Route path="/assessments" element={<Assessments />} />
            <Route path="/results/:sessionId" element={<Result />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="/assessment" element={<RequireAuth><Assessment /></RequireAuth>} />
          <Route path="/practice/:gameId" element={<RequireAuth><Game /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AppProvider>
  );
}
