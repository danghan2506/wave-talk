import type { NextApiRequest } from "next"
import type { NextApiResponseServerIo } from "@/types/types"
import { fetchCurrentProfilePages } from "@/lib/current-profile-pages"
import { writeChatMessage } from "@/lib/chat-write"

export default async function handler(req: NextApiRequest, res: NextApiResponseServerIo) {
  if (req.method !== "PATCH" && req.method !== "DELETE") return res.status(405).json({ error: "Method not allowed" })
  try {
    const profile = await fetchCurrentProfilePages(req)
    if (!profile) return res.status(401).json({ error: "Unauthorized" })
    const { channelId, serverId, messageId } = req.query
    if (typeof channelId !== "string" || typeof serverId !== "string" || typeof messageId !== "string") {
      return res.status(400).json({ error: "Missing chat identifier" })
    }
    const scope = { kind: "channel", id: channelId, serverId } as const
    return await writeChatMessage(res, scope, profile.id, { method: req.method, id: messageId, body: req.body })
  } catch (error) {
    console.error("[MESSAGES_UPDATE]", error)
    return res.status(500).json({ error: "Internal error" })
  }
}
