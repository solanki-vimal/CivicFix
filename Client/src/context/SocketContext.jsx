// The server authenticates this socket from the httpOnly JWT cookie. It
// assigns the connection to the current user's room; the client can request
// an existing public issue room, but cannot choose a user room.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, loading } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (loading || !user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      return undefined;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
    const socket = io(socketUrl, { withCredentials: true });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (error) => {
      setConnected(false);
      if (error.message === 'Authentication required' || error.message === 'Authentication failed') {
        socket.disconnect();
      }
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [loading, user?._id]);

  const joinIssueRoom = useCallback((issueId) => socketRef.current?.emit('joinIssueRoom', issueId), []);
  const leaveIssueRoom = useCallback((issueId) => socketRef.current?.emit('leaveIssueRoom', issueId), []);

  const value = { socket: socketRef.current, connected, joinIssueRoom, leaveIssueRoom };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
