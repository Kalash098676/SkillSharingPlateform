import { io } from 'socket.io-client';
import { API_URL } from './api';

export const createSocket = (token) =>
  io(API_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });
