let io

const setRealtimeServer = (server) => {
  io = server
}

const disconnectUser = (userId) => {
  if (userId) io?.in(`user:${idOf(userId)}`).disconnectSockets(true)
}

const idOf = (value) => value?._id?.toString() || value?.toString()

const emitComplaintEvent = (event, complaint, extraUserIds = []) => {
  if (!io || !complaint) return

  const rooms = new Set(['role:admin'])
  if (complaint.citizen) rooms.add(`user:${idOf(complaint.citizen)}`)
  if (complaint.assignedOfficer) rooms.add(`user:${idOf(complaint.assignedOfficer)}`)
  for (const userId of extraUserIds) {
    if (userId) rooms.add(`user:${idOf(userId)}`)
  }

  const payload = {
    complaintId: complaint.complaintId,
    status: complaint.status,
    updatedAt: complaint.updatedAt,
    type: event === 'complaint:assigned' ? 'assigned' : 'updated',
  }
  for (const room of rooms) io.to(room).emit(event, payload)
  if (event !== 'complaint:updated') {
    for (const room of rooms) io.to(room).emit('complaint:updated', payload)
  }
}

const emitUserNotification = (notification) => {
  if (!io || !notification?.recipient) return
  io.to(`user:${idOf(notification.recipient)}`).emit('notification:new', {
    _id: notification._id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    complaintId: notification.complaintId,
    status: notification.status,
    readAt: notification.readAt,
    createdAt: notification.createdAt,
  })
}

module.exports = {
  disconnectUser,
  emitComplaintEvent,
  emitUserNotification,
  setRealtimeServer,
}
