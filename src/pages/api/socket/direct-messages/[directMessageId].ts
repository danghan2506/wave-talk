import type { NextApiRequest } from "next"
import type { NextApiResponseServerIo } from "@/types/types"
import { fetchCurrentProfilePages } from "@/lib/current-profile-pages"
import { resolveConversationId } from "@/lib/conversation"
import { db } from "@/lib/db"
import { contentFormSchema } from "@/validation/form-schema"
import { emitChatMessage, findChatMember } from "@/lib/chat-access"
import { chatMessageSelect, messagePermissions, publicChatMessage } from "@/lib/chat-message"

export default async function handler(req: NextApiRequest, res: NextApiResponseServerIo) {
  if (req.method !== "PATCH" && req.method !== "DELETE") return res.status(405).json({ error: "Method not allowed" })
  try {
    const profile = await fetchCurrentProfilePages(req)
    if (!profile) return res.status(401).json({ error: "Unauthorized" })
    const { conversationId: requestedId, directMessageId } = req.query
    if (typeof requestedId !== "string" || typeof directMessageId !== "string") {
      return res.status(400).json({ error: "Missing chat identifier" })
    }
    const conversationId = await resolveConversationId(requestedId)
    const scope = { kind: "conversation", id: conversationId } as const
    const member = await findChatMember(scope, profile.id, true)
    if (!member) return res.status(404).json({ error: "Chat not found" })
    const where = { id: directMessageId, conversationId, deleted: false }
    const findMessage = () => db.directMessage.findFirst({ where, select: chatMessageSelect })
    const existing = await findMessage()
    if (!existing) return res.status(404).json({ error: "Message not found" })
    const permission = messagePermissions(scope.kind, member, existing.member.id)
    const deleting = req.method === "DELETE"
    if (deleting ? !permission.remove : !permission.edit || existing.fileUrl !== null) {
      return res.status(403).json({ error: "Forbidden" })
    }
    if (deleting) {
      const row = await db.directMessage.update({
        where, select: chatMessageSelect,
        data: { fileUrl: null, fileMime: null, content: "This message has been deleted.", deleted: true },
      })
      const message = publicChatMessage(row)
      await emitChatMessage(res.socket?.server?.io, scope, message, true)
      return res.status(200).json(message)
    }

    const input = contentFormSchema.safeParse(req.body)
    if (!input.success) return res.status(400).json({ error: input.error.issues[0].message })
    const { content } = input.data
    const { expectedUpdatedAt } = req.body
    if (content === existing.content) return res.status(200).json(publicChatMessage(existing))
    if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== existing.updatedAt.toISOString()) {
      return res.status(409).json({ error: "Message changed since editing began" })
    }

    // Advance the version even when two edits fall within the same millisecond.
    const updatedAt = new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1))
    const [row] = await db.directMessage.updateManyAndReturn({
      where: { ...where, memberId: member.id, fileUrl: null, updatedAt: existing.updatedAt },
      select: chatMessageSelect,
      data: { content, updatedAt },
    })
    if (!row) {
      const latest = await findMessage()
      if (!latest) return res.status(404).json({ error: "Message not found" })
      if (latest.member.id !== member.id || latest.fileUrl !== null) return res.status(403).json({ error: "Forbidden" })
      if (content === latest.content) return res.status(200).json(publicChatMessage(latest))
      return res.status(409).json({ error: "Message changed since editing began" })
    }
    const message = publicChatMessage(row)
    await emitChatMessage(res.socket?.server?.io, scope, message, true)
    return res.status(200).json(message)
  } catch (error) {
    console.error("[DIRECT-MESSAGES_UPDATE]", error)
    return res.status(500).json({ error: "Internal error" })
  }
}
