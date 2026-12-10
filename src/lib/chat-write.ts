import type { MemberRole } from "@/generated/prisma/enums"
import type { NextApiResponseServerIo } from "@/types/types"
import { db } from "@/lib/db"
import { emitChatMessage, type ChatScope } from "@/lib/chat-access"
import { chatMessageSelect, messagePermissions, publicChatMessage, type PublicChatMessage } from "@/lib/chat-message"
import { contentFormSchema, sendMessageSchema } from "@/validation/form-schema"

type Transaction = Parameters<Parameters<typeof db.$transaction>[0]>[0]
type LockedMember = { id: string, profileId: string, role: MemberRole, leftAt: Date | null }
type Command = { method: "POST", body: unknown } | { method: "PATCH" | "DELETE", id: string, body: unknown }
type Result = { status: number, error: string } | { message: PublicChatMessage, changed: boolean }

async function lockWriter(tx: Transaction, scope: ChatScope, profileId: string) {
  // FOR SHARE conflicts with both membership updates and deletion. Inspect the locked versions.
  const rows = scope.kind === "channel" ? await tx.$queryRaw<LockedMember[]>`
    SELECT m.id, m."profileId", m.role, m."leftAt"
    FROM "Member" m JOIN "Channel" c ON c."serverId" = m."serverId"
    WHERE m."profileId" = ${profileId} AND c.id = ${scope.id} AND c."serverId" = ${scope.serverId}
    FOR SHARE OF m
  ` : await tx.$queryRaw<LockedMember[]>`
    SELECT m.id, m."profileId", m.role, m."leftAt"
    FROM "Conversation" c JOIN "Member" m ON m.id IN (c."memberOneId", c."memberTwoId")
    WHERE c.id = ${scope.id} AND EXISTS (
      SELECT FROM "Member" actor WHERE actor."profileId" = ${profileId}
      AND actor.id IN (c."memberOneId", c."memberTwoId")
    )
    ORDER BY m.id COLLATE "C" FOR SHARE OF m
  `
  if (rows.some(member => member.leftAt !== null)) return undefined
  return rows.find(member => member.profileId === profileId)
}

async function write(tx: Transaction, scope: ChatScope, profileId: string, command: Command): Promise<Result> {
  const member = await lockWriter(tx, scope, profileId)
  if (!member) return { status: 404, error: "Chat not found" }
  const channel = scope.kind === "channel"
  const select = chatMessageSelect
  if (command.method === "POST") {
    const input = sendMessageSchema.safeParse(command.body)
    if (!input.success) return { status: 400, error: "Invalid message" }
    const data = { ...input.data, memberId: member.id }
    const [created] = channel
      ? await tx.message.createManyAndReturn({ data: { ...data, channelId: scope.id }, select, skipDuplicates: true })
      : await tx.directMessage.createManyAndReturn({ data: { ...data, conversationId: scope.id }, select, skipDuplicates: true })
    if (created) return { message: publicChatMessage(created), changed: true }
    const clientMessageId = data.clientMessageId
    if (!clientMessageId) throw Error("Missing message after insert")
    const key = { memberId: member.id, clientMessageId }
    const existing = channel
      ? await tx.message.findUniqueOrThrow({ where: { memberId_channelId_clientMessageId: { ...key, channelId: scope.id } }, select })
      : await tx.directMessage.findUniqueOrThrow({ where: { memberId_conversationId_clientMessageId: { ...key, conversationId: scope.id } }, select })
    return { message: publicChatMessage(existing), changed: false }
  }

  const where = { id: command.id, ...(channel ? { channelId: scope.id } : { conversationId: scope.id }), deleted: false }
  const findMessage = () => channel ? tx.message.findFirst({ where, select }) : tx.directMessage.findFirst({ where, select })
  const existing = await findMessage()
  if (!existing) return { status: 404, error: "Message not found" }
  const permission = messagePermissions(scope.kind, member, existing.member.id)
  if (command.method === "DELETE") {
    if (!permission.remove) return { status: 403, error: "Forbidden" }
    const data = { fileUrl: null, fileMime: null, content: "This message has been deleted.", deleted: true }
    const args = { where: { ...where, memberId: existing.member.id }, data, select }
    const [row] = channel ? await tx.message.updateManyAndReturn(args) : await tx.directMessage.updateManyAndReturn(args)
    return row ? { message: publicChatMessage(row), changed: true } : { status: 404, error: "Message not found" }
  }

  if (!permission.edit || existing.fileUrl !== null) return { status: 403, error: "Forbidden" }
  const input = contentFormSchema.safeParse(command.body)
  if (!input.success) return { status: 400, error: input.error.issues[0].message }
  const { content } = input.data
  const { expectedUpdatedAt } = command.body as { expectedUpdatedAt?: unknown }
  if (content === existing.content) return { message: publicChatMessage(existing), changed: false }
  const conflict = { status: 409, error: "Message changed since editing began" }
  if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== existing.updatedAt.toISOString()) return conflict

  const args = {
    where: { ...where, memberId: member.id, fileUrl: null, updatedAt: existing.updatedAt }, select,
    data: { content, updatedAt: new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1)) },
  }
  const [row] = channel ? await tx.message.updateManyAndReturn(args) : await tx.directMessage.updateManyAndReturn(args)
  if (row) return { message: publicChatMessage(row), changed: true }
  const latest = await findMessage()
  if (!latest) return { status: 404, error: "Message not found" }
  if (latest.member.id !== member.id || latest.fileUrl !== null) return { status: 403, error: "Forbidden" }
  return latest.content === content ? { message: publicChatMessage(latest), changed: false } : conflict
}

export async function writeChatMessage(res: NextApiResponseServerIo, scope: ChatScope, profileId: string, command: Command) {
  const result = await db.$transaction(tx => write(tx, scope, profileId, command))
  if ("error" in result) return res.status(result.status).json({ error: result.error })
  if (result.changed) await emitChatMessage(res.socket?.server?.io, scope, result.message, command.method !== "POST")
  return res.status(200).json(result.message)
}
