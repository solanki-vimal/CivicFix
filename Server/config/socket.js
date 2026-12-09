// Socket.IO connections authenticate with the same httpOnly JWT cookie as
// Express. User rooms are assigned by the server; clients cannot choose them.

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Issue = require('../models/Issue');

let io = null;

const readCookie = (header, name) => {
  const entry = header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!entry) return null;

  try {
    return decodeURIComponent(entry.slice(name.length + 1));
  } catch {
    return null;
  }
};

const init = (httpServer) => {
  const socketIo = require('socket.io');
  io = new socketIo.Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = readCookie(socket.handshake.headers.cookie, 'token');
    if (!token) return next(new Error('Authentication required'));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id role department isActive tokenVersion');
      if (
        !user ||
        !user.isActive ||
        (decoded.tokenVersion ?? 0) !== (user.tokenVersion || 0)
      ) return next(new Error('Authentication required'));

      socket.data.user = {
        id: String(user._id),
        role: user.role,
        departmentId: user.department ? String(user.department) : null,
      };
      socket.data.tokenExpiresAt = decoded.exp ? decoded.exp * 1000 : null;
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const { id: userId, role, departmentId } = socket.data.user;
    socket.join(`user:${userId}`);
    if (role === 'super_admin') socket.join('role:super_admin');
    if (role === 'dept_admin' && departmentId) socket.join(`department-admin:${departmentId}`);

    const expiresAt = socket.data.tokenExpiresAt;
    const expiryTimer = expiresAt
      ? setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt - Date.now()))
      : null;
    expiryTimer?.unref?.();
    socket.on('disconnect', () => {
      if (expiryTimer) clearTimeout(expiryTimer);
    });

    // Issue details are public in the REST API, so any authenticated user
    // may join an existing issue room. Validate IDs and existence before
    // accepting the join; no client can request another user's room.
    socket.on('joinIssueRoom', async (issueId, acknowledge) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (typeof issueId !== 'string' || !/^[0-9a-fA-F]{24}$/.test(issueId)) {
        return reply({ success: false, message: 'Invalid issue ID' });
      }

      try {
        const exists = await Issue.exists({ _id: issueId });
        if (!exists) return reply({ success: false, message: 'Issue not found' });
        await socket.join(`issue:${issueId}`);
        reply({ success: true });
      } catch {
        reply({ success: false, message: 'Could not join issue room' });
      }
    });

    socket.on('leaveIssueRoom', (issueId) => {
      if (typeof issueId === 'string' && /^[0-9a-fA-F]{24}$/.test(issueId)) {
        socket.leave(`issue:${issueId}`);
      }
    });
  });

  return io;
};

// Emit a new-issue event only to super admins and the admins of its department.
const emitToIssueAdmins = (departmentId, event, payload) => {
  if (!io) return;
  io.to('role:super_admin').to(`department-admin:${departmentId}`).emit(event, payload);
};

const emitToIssueRoom = (issueId, event, payload) => {
  if (!io) return;
  io.to(`issue:${issueId}`).emit(event, payload);
};

const emitToUser = (userId, event, payload) => {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
};

const disconnectUserSockets = (userId) => {
  if (!io) return;
  io.in(`user:${userId}`).disconnectSockets(true);
};

const refreshUserAdminRooms = async (userId, role, departmentId) => {
  if (!io) return;
  try {
    const sockets = await io.in(`user:${userId}`).fetchSockets();
    await Promise.all(sockets.map(async (socket) => {
      const oldAdminRooms = [...socket.rooms].filter(
        (room) => room === 'role:super_admin' || room.startsWith('department-admin:')
      );
      await Promise.all(oldAdminRooms.map((room) => socket.leave(room)));

      if (role === 'super_admin') await socket.join('role:super_admin');
      if (role === 'dept_admin' && departmentId) await socket.join(`department-admin:${departmentId}`);
    }));
  } catch {
    // If room membership cannot be refreshed, disconnect rather than leave
    // a socket with the user's previous privileges.
    disconnectUserSockets(userId);
  }
};

module.exports = {
  init,
  emitToIssueAdmins,
  emitToIssueRoom,
  emitToUser,
  disconnectUserSockets,
  refreshUserAdminRooms,
};
