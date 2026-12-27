import { createContext, use } from 'react';

export const SessionContext = createContext(null);
export const useSession = () => use(SessionContext);
