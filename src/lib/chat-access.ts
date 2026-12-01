import type { Prisma } from "@/generated/prisma/client"
import type { Server } from "socket.io"
import { db } from "./db"
import type { PublicChatMessage } from "./chat-message"

export type ChatScope = { kind: "channel" | "conversation", id: string, serverId?: string }

export function chatReaderWhere(scope: ChatScope): Prisma.MemberWhereInput {
  if (scope.kind === "channel") {
    return { serverId: scope.serverId, server: { channels: { some: { id: scope.id } } } }
  }
  return { OR: [
    { conversationsInitiated: { some: { id: scope.id } } },
    { conversationsReceived: { some: { id: scope.id } } },
  ] }
}

export function findChatMember(scope: ChatScope, profileId: string) {
  return db.member.findFirst({
    where: { ...chatReaderWhere(scope), profileId },
    select: { id: true, role: true },
  })
}

export async function emitChatMessage(io: Server | undefined, scope: ChatScope, message: PublicChatMessage, updated: boolean) {
  if (!io) return
  try {
    const readers = await db.member.findMany({ where: chatReaderWhere(scope), select: { profileId: true } })
    const rooms = readers.map(reader => profileRoom(reader.profileId))
    if (rooms.length) io.to(rooms).emit(`chat:${scope.id}:messages${updated ? ":update" : ""}`, message)
  } catch (error) {
    // HTTP polling reconciles the already committed mutation.
    console.warn("[CHAT_EVENT]", error)
  }
}

function profileRoom(id: string) {
  return `profile:${id}`
}

type SessionClaims = { sub: string, sid?: string, exp: number, sts?: string }
export async function resolveSocketIdentity(
  token: unknown,
  verify: (token: string) => Promise<SessionClaims>,
  lookup: (userId: string) => Promise<{ id: string } | null>,
) {
  if (typeof token !== "string" || !token) throw Error("Unauthorized")
  const claims = await verify(token)
  if (!claims.sid || claims.sts === "pending") throw Error("Unauthorized")
  const profile = await lookup(claims.sub)
  if (!profile) throw Error("Unauthorized")
  return { room: profileRoom(profile.id), expiresAt: claims.exp * 1000 }
}
