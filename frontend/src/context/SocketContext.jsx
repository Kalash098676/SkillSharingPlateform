import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createSocket } from '../services/socket';
import { useAuth } from './AuthContext';

const SocketContext = createContext({ socket: null, connected: false, isOnline: () => false });

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(() => new Set());

  useEffect(() => {
    if (!token || !user?._id) return undefined;
    const s = createSocket(token);
    setSocket(s);
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('presence:list', (ids) => setOnline(new Set(ids)));
    s.on('presence:update', ({ userId, online: isOn }) =>
      setOnline((prev) => {
        const next = new Set(prev);
        if (isOn) next.add(userId);
        else next.delete(userId);
        return next;
      })
    );
    s.on('account:suspended', ({ reason }) => {
      window.dispatchEvent(new CustomEvent('auth:logout', { detail: `Your account was suspended${reason ? `: ${reason}` : ''}` }));
    });
    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token, user?._id]);

  const value = useMemo(() => ({ socket, connected, isOnline: (id) => online.has(String(id)) }), [socket, connected, online]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);
