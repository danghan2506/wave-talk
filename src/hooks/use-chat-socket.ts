import { useSocket } from "@/components/provider/socket-provider"
import type { ChatPage } from "./use-chat-query"
import type { PublicChatMessage } from "@/lib/chat-message"
import { useQueryClient, type InfiniteData } from "@tanstack/react-query"
import { useEffect } from "react"

type ChatSocketProps = { addKey: string, updateKey: string, queryKey: string }

export function useChatSocket({ addKey, updateKey, queryKey }: ChatSocketProps) {
  const { socket } = useSocket()
  const client = useQueryClient()
  useEffect(() => {
    if (!socket) return
    function update(message: PublicChatMessage) {
      client.setQueryData<InfiniteData<ChatPage>>([queryKey], old => old && ({
        ...old,
        pages: old.pages.map(page => ({ ...page, items: page.items.map(item => item.id === message.id ? message : item) })),
      }))
    }
    function add(message: PublicChatMessage) {
      client.setQueryData<InfiniteData<ChatPage>>([queryKey], old => {
        if (!old?.pages.length || old.pages.some(page => page.items.some(item => item.id === message.id))) return old
        const [first, ...rest] = old.pages
        return { ...old, pages: [{ ...first, items: [message, ...first.items] }, ...rest] }
      })
    }
    socket.on(addKey, add)
    socket.on(updateKey, update)
    return () => {
      socket.off(addKey, add)
      socket.off(updateKey, update)
    }
  }, [client, socket, queryKey, addKey, updateKey])
}
