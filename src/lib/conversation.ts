import { db } from "@/lib/db"

const member = { select: { id: true, leftAt: true, profile: { select: { name: true, imageUrl: true } } } } as const
const members = { memberOne: member, memberTwo: member } as const

export async function getOrCreateConversation(viewerId: string, peerId: string) {
  const [memberOneId, memberTwoId] = [viewerId, peerId].sort()
  const pair = { memberOneId, memberTwoId }
  const where = { memberOneId_memberTwoId: pair }
  const existing = await db.conversation.findUnique({ where, include: members })
  if (existing || viewerId === peerId) return existing

  // Previously opened threads remain readable when a peer leaves.
  const participants = await db.member.findMany({
    where: { id: { in: [viewerId, peerId] }, leftAt: null },
    select: { serverId: true },
  })
  if (participants.length !== 2 || participants[0].serverId !== participants[1].serverId) return null

  // Keep the upsert flat so Prisma can use PostgreSQL ON CONFLICT on this pair.
  const { id } = await db.conversation.upsert({
    where,
    create: pair,
    update: { memberOneId },
    select: { id: true },
  })
  return db.conversation.findUnique({ where: { id }, include: members })
}

export async function resolveConversationId(id: string) {
  const alias = await db.conversationAlias.findUnique({ where: { id }, select: { conversationId: true } })
  return alias?.conversationId ?? id
}
