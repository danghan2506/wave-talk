"use client"
import qs from "query-string"
import { skipToken, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { useSocket } from "@/components/provider/socket-provider"
import { chatReceiptKey, compareMessages, listChatMessages, reconcileChatHistory, reconcileChatReceipts, type ChatHistory, type ChatPage, type MessageReceipt } from "@/lib/chat-history"

interface ChatQueryProps {
  queryKey: string
  apiUrl: string
  paramKey: "channelId" | "conversationId"
  paramValue: string
}

class ChatAccessError extends Error {}

export function useChatQuery({ queryKey, apiUrl, paramKey, paramValue }: ChatQueryProps) {
  const { isConnected } = useSocket()
  const client = useQueryClient()
  // Socket events and mutation receipts do not change server pagination cursors.
  const { data: receipts } = useQuery<MessageReceipt[]>({ queryKey: chatReceiptKey(queryKey), queryFn: skipToken })
  const query = useInfiniteQuery({
    queryKey: [queryKey],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }): Promise<ChatPage> => {
      async function fetchPage(cursor?: string): Promise<ChatPage> {
        const url = qs.stringifyUrl({ url: apiUrl, query: { cursor, [paramKey]: paramValue } }, { skipNull: true })
        const response = await fetch(url, { signal })
        if ([401, 403, 404].includes(response.status)) throw new ChatAccessError("Chat unavailable")
        if (!response.ok) throw new Error("Could not load chat")
        return response.json()
      }
      const page = await fetchPage(pageParam)
      if (pageParam) return page

      const previous = client.getQueryData<ChatHistory>([queryKey])?.pages[0]
      const head = previous?.items[0]
      if (!previous || !head) return page

      // Walk only to the last observed head, even after a large offline burst.
      const items = [...page.items]
      let nextCursor = page.nextCursor
      while (nextCursor && items.length && compareMessages(items.at(-1)!, head) > 0) {
        const older = await fetchPage(nextCursor)
        items.push(...older.items)
        nextCursor = older.nextCursor
      }
      // Include updated overlapping rows while keeping the cursor for explicit older pages.
      const tail = previous.items[previous.items.length - 1]
      const refreshed = items.filter(item => compareMessages(item, tail) >= 0)
      const oldestRefreshed = refreshed.at(-1)
      const retained = oldestRefreshed
        ? previous.items.filter(item => compareMessages(item, oldestRefreshed) < 0)
        : previous.items
      return { items: [...refreshed, ...retained], nextCursor: previous.nextCursor }
    },
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
    retry: (failures, error) => !(error instanceof ChatAccessError) && failures < 3,
    refetchInterval: isConnected ? 15000 : 1000,
    structuralSharing: reconcileChatHistory,
  })
  const data = query.error instanceof ChatAccessError ? undefined : query.data
  useEffect(() => {
    if (data) reconcileChatReceipts(client, queryKey, data)
  }, [client, queryKey, data, receipts])
  const messages = useMemo(() => data ? listChatMessages(data, receipts ?? []) : [], [data, receipts])
  return { ...query, data, messages }
}
