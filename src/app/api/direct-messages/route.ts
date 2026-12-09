import type { Prisma } from "@/generated/prisma/client"
import { NextResponse } from "next/server"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { findChatMember } from "@/lib/chat-access"
import { chatMessageSelect, publicChatMessage } from "@/lib/chat-message"
import { resolveConversationId } from "@/lib/conversation"
import { db } from "@/lib/db"

const MESSAGE_BATCH = 10

export async function GET(req: Request) {
  try {
    const profile = await fetchCurrentProfile()
    if (!profile) return new NextResponse("Unauthorized", { status: 401 })
    const { searchParams } = new URL(req.url)
    const requestedId = searchParams.get("conversationId")
    const cursor = searchParams.get("cursor")
    if (!requestedId) return new NextResponse("Missing conversationId", { status: 400 })
    const conversationId = await resolveConversationId(requestedId)
    const member = await findChatMember({ kind: "conversation", id: conversationId }, profile.id)
    if (!member) return new NextResponse("Chat not found", { status: 404 })
    const args = {
      where: { conversationId }, select: chatMessageSelect, take: MESSAGE_BATCH + 1,
      cursor: cursor ? { id: cursor, conversationId } : undefined,
      skip: cursor ? 1 : undefined,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    } satisfies Prisma.DirectMessageFindManyArgs
    const rows = await db.directMessage.findMany<typeof db.directMessage, Prisma.DirectMessageFindManyArgs, typeof args>(args)
    return NextResponse.json({
      items: rows.slice(0, MESSAGE_BATCH).map(publicChatMessage),
      nextCursor: rows.length > MESSAGE_BATCH ? rows[MESSAGE_BATCH - 1].id : null,
    })
  } catch (error) {
    console.error("[DIRECT-MESSAGES_GET]", error)
    return new NextResponse("Internal error", { status: 500 })
  }
}
