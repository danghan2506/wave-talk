import { randomUUID } from "node:crypto"
import { db } from "@/lib/db"

const member = { select: { id: true, leftAt: true, profile: { select: { name: true, imageUrl: true } } } } as const
const members = { memberOne: member, memberTwo: member } as const

export async function getOrCreateConversation(viewerId: string, peerId: string) {
  const [memberOneId, memberTwoId] = [viewerId, peerId].sort()
  const pair = { memberOneId, memberTwoId }
  const where = { memberOneId_memberTwoId: pair }
  const existing = await db.conversation.findUnique({ where, include: members })
  if (existing || viewerId === peerId) return existing

  // Shared locks let concurrent opens proceed together and order creation against leave or kick.
  await db.$executeRaw`
    WITH participants AS MATERIALIZED (
      SELECT id, "serverId", "leftAt" FROM "Member"
      WHERE id IN (${memberOneId}, ${memberTwoId})
      ORDER BY id COLLATE "C" FOR SHARE
    )
    INSERT INTO "Conversation" (id, "memberOneId", "memberTwoId")
    SELECT ${randomUUID()}, first_member.id, second_member.id
    FROM participants first_member
    JOIN participants second_member ON first_member."serverId" = second_member."serverId"
    WHERE first_member.id = ${memberOneId} AND second_member.id = ${memberTwoId}
      AND first_member."leftAt" IS NULL AND second_member."leftAt" IS NULL
    ON CONFLICT ("memberOneId", "memberTwoId") DO NOTHING
  `
  // A concurrent open may have created a thread before the departure.
  return db.conversation.findUnique({ where, include: members })
}

export async function resolveConversationId(id: string) {
  const alias = await db.conversationAlias.findUnique({ where: { id }, select: { conversationId: true } })
  return alias?.conversationId ?? id
}
