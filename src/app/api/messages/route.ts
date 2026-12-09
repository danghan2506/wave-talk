import type { Prisma } from "@/generated/prisma/client"
import { NextResponse } from "next/server"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { findChatMember } from "@/lib/chat-access"
import { chatMessageSelect, publicChatMessage } from "@/lib/chat-message"
import { db } from "@/lib/db"

const MESSAGE_BATCH = 10

export async function GET(req: Request) {
  try {
    const profile = await fetchCurrentProfile()
    if (!profile) return new NextResponse("Unauthorized", { status: 401 })
    const { searchParams } = new URL(req.url)
    const channelId = searchParams.get("channelId")
    const cursor = searchParams.get("cursor")
    if (!channelId) return new NextResponse("Missing channelId", { status: 400 })
    const member = await findChatMember({ kind: "channel", id: channelId }, profile.id)
    if (!member) return new NextResponse("Chat not found", { status: 404 })
    const args = {
      where: { channelId }, select: chatMessageSelect, take: MESSAGE_BATCH + 1,
      cursor: cursor ? { id: cursor, channelId } : undefined,
      skip: cursor ? 1 : undefined,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    } satisfies Prisma.MessageFindManyArgs
    const rows = await db.message.findMany<typeof db.message, Prisma.MessageFindManyArgs, typeof args>(args)
    return NextResponse.json({
      items: rows.slice(0, MESSAGE_BATCH).map(publicChatMessage),
      nextCursor: rows.length > MESSAGE_BATCH ? rows[MESSAGE_BATCH - 1].id : null,
    })
  } catch (error) {
    console.error("[MESSAGES_GET]", error)
    return new NextResponse("Internal error", { status: 500 })
  }
}
