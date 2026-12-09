import { NextRequest, NextResponse } from "next/server"
import { AccessToken } from "livekit-server-sdk"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { findChatMember } from "@/lib/chat-access"
import { resolveConversationId } from "@/lib/conversation"
import { db } from "@/lib/db"

export const revalidate = 0

function json(body: { error: string } | { token: string }, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

export async function GET(req: NextRequest) {
  try {
    const profile = await fetchCurrentProfile()
    if (!profile) return json({ error: "Unauthorized" }, 401)

    const requestedId = req.nextUrl.searchParams.get("room")
    const kind = req.nextUrl.searchParams.get("kind")
    if (!requestedId || (kind !== "channel" && kind !== "conversation")) {
      return json({ error: "Invalid room" }, 400)
    }
    const id = kind === "conversation" ? await resolveConversationId(requestedId) : requestedId
    let serverId: string | undefined
    if (kind === "channel") {
      const channel = await db.channel.findUnique({ where: { id }, select: { type: true, serverId: true } })
      if (!channel || (channel.type !== "AUDIO" && channel.type !== "VIDEO")) {
        return json({ error: "Room unavailable" }, 404)
      }
      serverId = channel.serverId
    }
    const member = await findChatMember({ kind, id, serverId }, profile.id, true)
    if (!member) return json({ error: "Room unavailable" }, 404)

    const key = process.env.LIVEKIT_API_KEY
    const secret = process.env.LIVEKIT_API_SECRET
    if (!key || !secret || !process.env.NEXT_PUBLIC_LIVEKIT_URL) {
      return json({ error: "Room service unavailable" }, 503)
    }
    // Older profiles interpolated a missing Clerk name field as the literal "null".
    const name = profile.name === "null null" ? "Participant" : profile.name.replace(/^null | null$/g, "")
    const token = new AccessToken(key, secret, {
      identity: profile.id, name, ttl: "5m",
      metadata: JSON.stringify({ imageUrl: profile.imageUrl }),
    })
    token.addGrant({ room: `${kind}:${id}`, roomJoin: true, canPublish: true, canSubscribe: true })
    return json({ token: await token.toJwt() })
  } catch {
    return json({ error: "Room service unavailable" }, 503)
  }
}
