import { io } from 'socket.io-client'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
let socket

export function connectRealtime() {
  if (!socket) {
    socket = io(new URL(apiUrl, window.location.origin).origin, {
      autoConnect: false,
      withCredentials: true,
    })
  }
  if (!socket.connected) socket.connect()
  return socket
}

export function disconnectRealtime() {
  socket?.disconnect()
}

export function getRealtimeSocket() {
  return socket
}
