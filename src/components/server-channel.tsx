"use client"

import { ChannelType, MemberRole } from "@/generated/prisma/enums"
import { cn } from "@/lib/utils"
import type { ServerChannelsProps } from "@/types/types"
import { Edit, Lock, MessageSquareMore, Mic, Trash, Video } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useModal } from "@/hooks/use-modal-store"
import ActionTooltip from "./action-tooltip"
import { Button } from "./ui/button"

const iconMap = {
  [ChannelType.TEXT]: MessageSquareMore,
  [ChannelType.AUDIO]: Mic,
  [ChannelType.VIDEO]: Video,
}

const ServerChannel = ({ channel, server, role }: ServerChannelsProps) => {
  const router = useRouter()
  const params = useParams()
  const onOpen = useModal(state => state.onOpen)
  const Icon = iconMap[channel.type]
  const selected = params?.channelId === channel.id
  const systemChannel = channel.name === "general"

  return (
    <div className={cn("mb-1 flex min-w-0 items-center gap-1 rounded-md", selected && "bg-secondary")}>
      <button
        type="button"
        onClick={() => router.push(`/servers/${server.id}/channels/${channel.id}`)}
        aria-current={selected ? "page" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-semibold text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{channel.name}</span>
        {systemChannel && <Lock className="ml-auto size-4 shrink-0" />}
      </button>
      {!systemChannel && role !== MemberRole.GUEST && (
        <>
          <ActionTooltip label="Edit channel">
            <Button
              type="button" variant="ghost" size="icon" aria-label="Edit channel"
              onClick={event => onOpen("editChannel", { channel, server, returnFocusTo: event.currentTarget })}
            >
              <Edit />
            </Button>
          </ActionTooltip>
          <ActionTooltip label="Delete channel">
            <Button
              type="button" variant="ghost" size="icon" aria-label="Delete channel"
              onClick={event => onOpen("deleteChannel", { channel, server, returnFocusTo: event.currentTarget })}
            >
              <Trash />
            </Button>
          </ActionTooltip>
        </>
      )}
    </div>
  )
}

export default ServerChannel
