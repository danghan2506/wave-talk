import type { NextApiRequest } from "next"
import { clerkClient, verifyToken } from "@clerk/nextjs/server"
import { Server } from "socket.io"
import { db } from "@/lib/db"
import { resolveSocketIdentity } from "@/lib/chat-access"
import { SOCKET_PATH } from "@/lib/socket-path"
import type { NextApiResponseServerIo } from "@/types/types"

export const config = { api: { bodyParser: false } }

export default function ioHandler(_req: NextApiRequest, res: NextApiResponseServerIo) {
  if (!res.socket.server.io) {
    const io = new Server(res.socket.server, { path: SOCKET_PATH, addTrailingSlash: false, destroyUpgrade: false })
    io.use(async (socket, next) => {
      try {
        const identity = await resolveSocketIdentity(socket.handshake.auth.token, async token => {
          const site = process.env.NEXT_PUBLIC_SITE_URL
          const claims = await verifyToken(token, {
            secretKey: process.env.CLERK_SECRET_KEY,
            ...(site && { authorizedParties: [new URL(site).origin] }),
          })
          if (!claims.sid) throw Error("Unauthorized")
          const session = await (await clerkClient()).sessions.getSession(claims.sid)
          if (session.status !== "active" || session.userId !== claims.sub) throw Error("Unauthorized")
          return claims
        }, userId => db.profile.findUnique({ where: { userId }, select: { id: true } }))
        if (identity.expiresAt <= Date.now()) throw Error("Unauthorized")
        socket.data.identity = identity
        next()
      } catch {
        next(new Error("Unauthorized"))
      }
    })
    io.on("connection", socket => {
      const { room, expiresAt } = socket.data.identity
      void socket.join(room)
      const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt - Date.now()))
      socket.once("disconnect", () => clearTimeout(expiry))
    })
    res.socket.server.io = io
  }
  res.end()
}
