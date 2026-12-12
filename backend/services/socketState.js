// Shared Socket.IO references, kept separate to avoid circular imports.
export const socketState = {
  io: null,
  online: new Map(), // userId -> number of open sockets
};

export const emitToUser = (userId, event, payload) => {
  socketState.io?.to(`user:${String(userId)}`).emit(event, payload);
};

export const isOnline = (userId) => socketState.online.has(String(userId));

// Admin sockets join the "admins" room on connect (see socketService.js); used for live admin dashboards.
export const emitToAdmins = (event, payload) => {
  socketState.io?.to('admins').emit(event, payload);
};
