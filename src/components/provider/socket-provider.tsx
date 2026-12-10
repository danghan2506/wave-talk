"use client"
import { ModalStoreProvider } from "@/hooks/use-modal-store"
import { SOCKET_PATH } from "@/lib/socket-path"
import { useAuth } from "@clerk/nextjs"
import { io, type Socket } from "socket.io-client"
import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

const SocketContext = createContext<{ socket: Socket | null, isConnected: boolean }>({ socket: null, isConnected: false })
export const useSocket = () => useContext(SocketContext)

export function SocketProvider({ children }: { children: ReactNode }) {
  const { userId, sessionId } = useAuth()
  // A new Clerk identity gets its own socket, QueryClient, and mounted transcript.
  return <SessionSocket key={JSON.stringify([userId, sessionId])} signedIn={Boolean(userId && sessionId)}>{children}</SessionSocket>
}

function SessionSocket({ signedIn, children }: { signedIn: boolean, children: ReactNode }) {
  const { getToken } = useAuth()
  const [socket, setSocket] = useState<Socket | null>(null)
  const [isConnected, setConnected] = useState(false)
  useEffect(() => {
    if (!signedIn) return
    const controller = new AbortController()
    const origin = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin
    let timer: ReturnType<typeof setTimeout> | undefined
    let delay = 1000
    const client = io(origin, {
      path: SOCKET_PATH, addTrailingSlash: false, autoConnect: false,
      auth: async callback => {
        let token = null
        try { token = await getToken({ skipCache: true }) } catch { /* HTTP polling continues. */ }
        if (!controller.signal.aborted) callback({ token })
      },
    })
    async function connect() {
      timer = undefined
      if (controller.signal.aborted || client.connected) return
      try {
        // Bootstrap uses a regular authenticated HTTP route before the first Engine.IO request.
        const response = await fetch(new URL("/api/socket/bootstrap", origin), {
          credentials: "include", cache: "no-store", redirect: "error", signal: controller.signal,
        })
        if (!response.ok) throw Error("Socket bootstrap failed")
        if (!controller.signal.aborted) client.connect()
      } catch {
        queueRetry()
      }
    }
    function queueRetry() {
      if (controller.signal.aborted || timer) return
      timer = setTimeout(() => { void connect() }, delay)
      delay = Math.min(delay * 2, 15000)
    }
    client.on("connect", () => {
      clearTimeout(timer)
      timer = undefined
      delay = 1000
      setSocket(client)
      setConnected(true)
    })
    client.on("disconnect", reason => {
      setConnected(false)
      if (reason === "io server disconnect") void connect()
    })
    client.on("connect_error", queueRetry)
    void connect()
    return () => {
      controller.abort()
      clearTimeout(timer)
      client.off()
      client.disconnect()
    }
  }, [getToken, signedIn])
  return <SocketContext.Provider value={{ socket, isConnected }}><ModalStoreProvider>{children}</ModalStoreProvider></SocketContext.Provider>
}
