import { replaceEqualDeep, type InfiniteData, type QueryClient } from "@tanstack/react-query"
import type { PublicChatMessage } from "@/lib/chat-message"

export type ChatPage = { items: PublicChatMessage[], nextCursor: string | null }
export type ChatHistory = InfiniteData<ChatPage>
export type MessageReceipt = { message: PublicChatMessage, created: boolean }

export function chatReceiptKey(queryKey: string) {
  return [queryKey, "receipts"]
}

export function compareMessages(a: PublicChatMessage, b: PublicChatMessage) {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1
}

function isNewer(a: PublicChatMessage, b: PublicChatMessage) {
  // A soft delete is terminal, including when two mutations share a timestamp.
  if (a.deleted !== b.deleted) return a.deleted
  return a.updatedAt > b.updatedAt
}

export function cacheChatMessage(client: QueryClient, queryKey: string, message: PublicChatMessage, created: boolean) {
  client.setQueryData<MessageReceipt[]>(chatReceiptKey(queryKey), (old = []) => {
    const existing = old.find(receipt => receipt.message.id === message.id)
    if (!existing) return [...old, { message, created }]
    const latest = isNewer(message, existing.message) ? message : existing.message
    const knownCreation = created || existing.created
    if (latest === existing.message && knownCreation === existing.created) return old
    return old.map(receipt => receipt === existing ? { message: latest, created: knownCreation } : receipt)
  })
}

export function reconcileChatHistory(previous: unknown, incoming: unknown) {
  const old = previous as ChatHistory | undefined
  const next = incoming as ChatHistory
  if (!old) return next
  const previousMessages = new Map(old.pages.flatMap(page => page.items.map(item => [item.id, item] as const)))
  const pages = next.pages.map(page => ({
    ...page,
    items: page.items.map(item => {
      const cached = previousMessages.get(item.id)
      return cached && isNewer(cached, item) ? cached : item
    }),
  }))
  return replaceEqualDeep(old, { ...next, pages })
}

export function reconcileChatReceipts(client: QueryClient, queryKey: string, history: ChatHistory) {
  const messages = new Map(history.pages.flatMap(page => page.items.map(item => [item.id, item] as const)))
  client.setQueryData<MessageReceipt[]>(chatReceiptKey(queryKey), old => {
    if (!old?.length) return old
    const pending = old.filter(({ message }) => {
      const confirmed = messages.get(message.id)
      return !confirmed || isNewer(message, confirmed)
    })
    return pending.length === old.length ? old : pending
  })
}

export function listChatMessages(history: ChatHistory, receipts: MessageReceipt[]) {
  const items = history.pages.flatMap(page => page.items)
  const messages = new Map(items.map(message => [message.id, message]))
  const lastPage = history.pages.at(-1)
  const oldest = lastPage?.items.at(-1)
  for (const { message, created } of receipts) {
    const known = messages.get(message.id)
    if (known ? isNewer(message, known) : created && (!lastPage?.nextCursor || !oldest || compareMessages(message, oldest) > 0)) {
      messages.set(message.id, message)
    }
  }
  return Array.from(messages.values()).sort(compareMessages)
}
