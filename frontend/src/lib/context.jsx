import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onDataChange, store } from './store.js';

const AppCtx = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still loading
  const [childId, setChildIdState] = useState(() => {
    try { return localStorage.getItem('leo-child') || null; } catch { return null; }
  });

  useEffect(() => {
    let off = () => {};
    store.init().then(() => { off = store.onAuthChange((u) => setUser(u)); });
    return () => off();
  }, []);

  const setChildId = useCallback((id) => {
    setChildIdState(id);
    try { id ? localStorage.setItem('leo-child', id) : localStorage.removeItem('leo-child'); } catch { /* ignore */ }
  }, []);

  return <AppCtx.Provider value={{ user, childId, setChildId }}>{children}</AppCtx.Provider>;
}

export const useApp = () => useContext(AppCtx);

// Runs an async loader and re-runs it whenever stored data changes.
export function useData(loader, deps = []) {
  const [state, setState] = useState({ data: undefined, loading: true, error: null });
  useEffect(() => {
    let alive = true;
    const run = () => loader()
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((error) => alive && setState({ data: undefined, loading: false, error }));
    run();
    const off = onDataChange(run);
    return () => { alive = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

// Children list with the selected child resolved (falls back to the first child)
export function useChildren() {
  const { user, childId, setChildId } = useApp();
  const { data: children = [], loading } = useData(() => (user ? store.listChildren() : Promise.resolve([])), [user?.uid]);
  const child = children.find((c) => c.id === childId) || children[0] || null;
  return { children, child, loading, setChildId };
}
