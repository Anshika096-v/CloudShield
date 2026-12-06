import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const DataContext = createContext({ version: 0, refresh: () => {} });

export function DataProvider({ children }) {
  const [version, setVersion] = useState(0);
  const [syncedAt, setSyncedAt] = useState(Date.now());
  const refresh = useCallback(() => {
    setVersion((value) => value + 1);
    setSyncedAt(Date.now());
  }, []);
  return (
    <DataContext.Provider value={{ version, refresh, syncedAt }}>{children}</DataContext.Provider>
  );
}

export function useData() {
  return useContext(DataContext);
}

/**
 * Small fetch-on-mount hook. It re-runs whenever the global data version
 * changes, so a simulation updates every page.
 */
export function useApi(loader, deps = []) {
  const { version } = useData();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let active = true;
    setState((previous) => ({ data: previous.data, loading: true, error: null }));
    loaderRef
      .current()
      .then((data) => {
        if (active) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (active) setState({ data: null, loading: false, error: error.message });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);

  return state;
}
