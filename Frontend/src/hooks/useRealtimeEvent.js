import { useEffect, useRef } from 'react'
import { connectRealtime } from '../services/realtime'

function useRealtimeEvent(eventName, callback, enabled = true) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    if (!enabled) return undefined
    const socket = connectRealtime()
    const handler = (...args) => callbackRef.current(...args)
    socket.on(eventName, handler)
    return () => socket.off(eventName, handler)
  }, [eventName, enabled])
}

export default useRealtimeEvent
