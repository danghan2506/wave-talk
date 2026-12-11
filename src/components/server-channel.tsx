"use client"

import { ChannelType, MemberRole } from "@/generated/prisma/enums"
import { cn } from "@/lib/utils"
import type { ServerChannelsProps } from "@/types/types"
import { Edit, Lock, MessageSquareMore, Mic, MoreHorizontal, Trash, Video } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useModal } from "@/hooks/use-modal-store"
import { Button } from "./ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu"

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
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Channel options">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onOpen("editChannel", { channel, server })}>
              <Edit /> Edit channel
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => onOpen("deleteChannel", { channel, server })}>
              <Trash /> Delete channel
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

export default ServerChannel
