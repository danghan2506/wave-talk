import type { NextApiRequest } from "next"
import type { NextApiResponseServerIo } from "@/types/types"
import { fetchCurrentProfilePages } from "@/lib/current-profile-pages"
import { db } from "@/lib/db"
import { emitChatMessage, findChatMember } from "@/lib/chat-access"
import { chatMessageSelect, messagePermissions, publicChatMessage } from "@/lib/chat-message"

export default async function handler(req: NextApiRequest, res: NextApiResponseServerIo) {
  if (req.method !== "PATCH" && req.method !== "DELETE") return res.status(405).json({ error: "Method not allowed" })
  try {
    const profile = await fetchCurrentProfilePages(req)
    if (!profile) return res.status(401).json({ error: "Unauthorized" })
    const { conversationId, directMessageId } = req.query
    if (typeof conversationId !== "string" || typeof directMessageId !== "string") {
      return res.status(400).json({ error: "Missing chat identifier" })
    }
    const scope = { kind: "conversation", id: conversationId } as const
    const member = await findChatMember(scope, profile.id)
    if (!member) return res.status(404).json({ error: "Chat not found" })
    const where = { id: directMessageId, conversationId, deleted: false }
    const existing = await db.directMessage.findFirst({ where, select: { memberId: true, fileUrl: true } })
    if (!existing) return res.status(404).json({ error: "Message not found" })
    const permission = messagePermissions(scope.kind, member, existing.memberId)
    const deleting = req.method === "DELETE"
    if (deleting ? !permission.remove : !permission.edit || existing.fileUrl !== null) {
      return res.status(403).json({ error: "Forbidden" })
    }
    const content = req.body?.content
    if (!deleting && (typeof content !== "string" || !content)) return res.status(400).json({ error: "Content missing" })
    const row = await db.directMessage.update({
      where, select: chatMessageSelect,
      data: deleting ? { fileUrl: null, content: "This message has been deleted.", deleted: true } : { content },
    })
    const message = publicChatMessage(row)
    await emitChatMessage(res.socket?.server?.io, scope, message, true)
    return res.status(200).json(message)
  } catch (error) {
    console.error("[DIRECT-MESSAGES_UPDATE]", error)
    return res.status(500).json({ error: "Internal error" })
  }
}
