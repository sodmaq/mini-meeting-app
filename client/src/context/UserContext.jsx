import { createContext, useContext, useMemo, useState } from 'react';

const UserContext = createContext(null);
const KEY = 'meetspace.displayName';

const read = () => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };

export function UserProvider({ children }) {
  const [name, setNameState] = useState(read);
  const value = useMemo(() => ({
    name,
    setName: (next) => { setNameState(next); try { sessionStorage.setItem(KEY, next); } catch { /* storage unavailable */ } },
  }), [name]);
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export const useUser = () => {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used inside <UserProvider>');
  return ctx;
};
