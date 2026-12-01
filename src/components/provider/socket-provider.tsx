"use client"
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
    let active = true
    const client = io(process.env.NEXT_PUBLIC_SITE_URL, {
      path: "/api/socket/socket", addTrailingSlash: false, autoConnect: false,
      auth: async callback => {
        let token = null
        try { token = await getToken({ skipCache: true }) } catch { /* HTTP polling continues. */ }
        if (active) callback({ token })
      },
    })
    client.on("connect", () => { setSocket(client); setConnected(true) })
    client.on("disconnect", reason => {
      setConnected(false)
      if (active && reason === "io server disconnect") client.connect()
    })
    client.connect()
    return () => {
      active = false
      client.off()
      client.disconnect()
    }
  }, [getToken, signedIn])
  return <SocketContext.Provider value={{ socket, isConnected }}>{children}</SocketContext.Provider>
}
