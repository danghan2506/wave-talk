"use client"
import qs from "query-string"
import { useInfiniteQuery } from "@tanstack/react-query"
import { useSocket } from "@/components/provider/socket-provider"
import type { PublicChatMessage } from "@/lib/chat-message"

export type ChatPage = { items: PublicChatMessage[], nextCursor: string | null }
interface ChatQueryProps {
  queryKey: string
  apiUrl: string
  paramKey: "channelId" | "conversationId"
  paramValue: string
}

class ChatAccessError extends Error {}

export function useChatQuery({ queryKey, apiUrl, paramKey, paramValue }: ChatQueryProps) {
  const { isConnected } = useSocket()
  const query = useInfiniteQuery({
    queryKey: [queryKey],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }): Promise<ChatPage> => {
      const url = qs.stringifyUrl({ url: apiUrl, query: { cursor: pageParam, [paramKey]: paramValue } }, { skipNull: true })
      const response = await fetch(url, { signal })
      if ([401, 403, 404].includes(response.status)) throw new ChatAccessError("Chat unavailable")
      if (!response.ok) throw new Error("Could not load chat")
      return response.json()
    },
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
    retry: (failures, error) => !(error instanceof ChatAccessError) && failures < 3,
    // HTTP also reconciles events emitted by another server instance.
    refetchInterval: isConnected ? 15000 : 1000,
  })
  return { ...query, data: query.error instanceof ChatAccessError ? undefined : query.data }
}
