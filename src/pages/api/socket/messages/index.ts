import type { NextApiRequest } from "next"
import type { NextApiResponseServerIo } from "@/types/types"
import { fetchCurrentProfilePages } from "@/lib/current-profile-pages"
import { db } from "@/lib/db"
import { emitChatMessage, findChatMember } from "@/lib/chat-access"
import { chatMessageSelect, publicChatMessage } from "@/lib/chat-message"
import { createMessageOnce, sendMessageSchema } from "@/lib/send-message"

export default async function handler(req: NextApiRequest, res: NextApiResponseServerIo) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" })
  try {
    const profile = await fetchCurrentProfilePages(req)
    if (!profile) return res.status(401).json({ error: "Unauthorized" })
    const { channelId, serverId } = req.query
    if (typeof channelId !== "string" || typeof serverId !== "string") {
      return res.status(400).json({ error: "Missing chat identifier" })
    }
    const scope = { kind: "channel", id: channelId, serverId } as const
    const member = await findChatMember(scope, profile.id)
    if (!member) return res.status(404).json({ error: "Chat not found" })
    const input = sendMessageSchema.safeParse(req.body)
    if (!input.success) return res.status(400).json({ error: "Invalid message" })
    const data = { ...input.data, channelId, memberId: member.id }
    const { row, created } = await createMessageOnce(
      data.clientMessageId,
      () => db.message.create({ data, select: chatMessageSelect }),
      clientMessageId => db.message.findUnique({
        where: { memberId_channelId_clientMessageId: { memberId: member.id, channelId, clientMessageId } },
        select: chatMessageSelect,
      }),
    )
    const message = publicChatMessage(row)
    if (created) await emitChatMessage(res.socket?.server?.io, scope, message, false)
    return res.status(200).json(message)
  } catch (error) {
    console.error("[MESSAGES_POST]", error)
    return res.status(500).json({ error: "Internal error" })
  }
}
