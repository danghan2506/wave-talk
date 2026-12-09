import { useSocket } from "@/components/provider/socket-provider"
import type { PublicChatMessage } from "@/lib/chat-message"
import { cacheChatMessage } from "@/lib/chat-history"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

type ChatSocketProps = { addKey: string, updateKey: string, queryKey: string }

export function useChatSocket({ addKey, updateKey, queryKey }: ChatSocketProps) {
  const { socket } = useSocket()
  const client = useQueryClient()
  useEffect(() => {
    if (!socket) return
    const add = (message: PublicChatMessage) => cacheChatMessage(client, queryKey, message, true)
    const update = (message: PublicChatMessage) => cacheChatMessage(client, queryKey, message, false)
    const synchronize = () => { void client.invalidateQueries({ queryKey: [queryKey], exact: true }) }
    socket.on(addKey, add)
    socket.on(updateKey, update)
    socket.on("connect", synchronize)
    if (socket.connected) synchronize()
    return () => {
      socket.off(addKey, add)
      socket.off(updateKey, update)
      socket.off("connect", synchronize)
    }
  }, [client, socket, queryKey, addKey, updateKey])
}
