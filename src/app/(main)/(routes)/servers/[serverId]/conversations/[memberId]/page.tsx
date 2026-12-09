import ChatHeader from "@/components/chat/chat-header"
import ChatInput from "@/components/chat/chat-input"
import ChatMessages from "@/components/chat/chat-messages"
import { getOrCreateConversation } from "@/lib/conversation"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { db } from "@/lib/db"
import { redirect } from "next/navigation"

export default async function MemberIdPage({ params }: { params: Promise<{ memberId: string, serverId: string }> }) {
  const profile = await fetchCurrentProfile()
  if (!profile) return redirect("/sign-in")
  const { serverId, memberId } = await params
  const currentMember = await db.member.findFirst({
    where: { serverId, profileId: profile.id, leftAt: null },
    select: { id: true, role: true },
  })
  if (!currentMember) return redirect("/")
  const peer = await db.member.findFirst({
    where: { OR: [{ id: memberId }, { aliases: { some: { id: memberId } } }] },
    select: { id: true },
  })
  if (!peer) return redirect(`/servers/${serverId}`)

  const conversation = await getOrCreateConversation(currentMember.id, peer.id)
  if (!conversation) return redirect(`/servers/${serverId}`)
  if (peer.id !== memberId) return redirect(`/servers/${serverId}/conversations/${peer.id}`)
  const otherMember = conversation.memberOne.id === currentMember.id ? conversation.memberTwo : conversation.memberOne
  const readOnly = !!otherMember.leftAt
  const { name, imageUrl } = otherMember.profile
  const query = { conversationId: conversation.id }
  return (
    <div className="flex h-dvh flex-col bg-white dark:bg-[#313338]">
      <ChatHeader imageUrl={imageUrl} name={name} serverId={serverId} type="conversation" />
      <ChatMessages
        key={conversation.id}
        member={currentMember}
        readOnly={readOnly}
        name={name}
        chatId={conversation.id}
        type="conversation"
        apiUrl="/api/direct-messages"
        paramKey="conversationId"
        paramValue={conversation.id}
        socketUrl="/api/socket/direct-messages"
        socketQuery={query}
      />
      {readOnly ? (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">
          {name} has left this server. This conversation is read-only.
        </p>
      ) : (
        <ChatInput key={conversation.id} name={name} type="conversation" apiUrl="/api/socket/direct-messages" query={query} />
      )}
    </div>
  )
}
