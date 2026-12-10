import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { act, createElement, useEffect } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { parseHTML } from "linkedom"
import type { PublicChatMessage } from "../src/lib/chat-message"

import { ModalStoreProvider } from "../src/hooks/use-modal-store"

const modules = createRequire(__filename)
function fixture(path: string, exports: object) {
  modules.cache[modules.resolve(path)] = { exports, loaded: true } as NodeJS.Module
}

const databaseUrl = process.env.MESSAGE_DELIVERY_DATABASE_URL
const routes = [
  { path: "messages", param: "channelId" },
  { path: "direct-messages", param: "conversationId" },
] as const

test("channel and DM delivery persist with a cold socket, replay a lost response and traverse tied history", { skip: !databaseUrl }, async t => {
  const target = new URL(databaseUrl!)
  assert.equal(target.hostname, "127.0.0.1")
  assert.equal(target.port, "55439")
  assert.equal(target.pathname, "/wavetalk_message_delivery")
  const { PrismaClient } = await import("../src/generated/prisma/client")
  const db = new PrismaClient({ datasourceUrl: databaseUrl })
  const a = await db.profile.create({ data: { userId: randomUUID(), name: "A", imageUrl: "/a", email: "a@example.invalid" } })
  const b = await db.profile.create({ data: { userId: randomUUID(), name: "B", imageUrl: "/b", email: "b@example.invalid" } })
  t.after(async () => {
    try { await db.profile.deleteMany({ where: { id: { in: [a.id, b.id] } } }) }
    finally { await db.$disconnect() }
  })
  const server = await db.server.create({ data: { name: "Fixture", imageUrl: "/s", inviteCode: randomUUID(), profileId: a.id } })
  const author = await db.member.create({ data: { profileId: a.id, serverId: server.id } })
  const reader = await db.member.create({ data: { profileId: b.id, serverId: server.id } })
  const channel = await db.channel.create({ data: { name: "Fixture", profileId: a.id, serverId: server.id } })
  const [memberOneId, memberTwoId] = [author.id, reader.id].sort()
  const dm = await db.conversation.create({ data: { memberOneId, memberTwoId } })

  fixture("../src/lib/db", { db })
  fixture("../src/lib/current-profile-pages", { fetchCurrentProfilePages: () => a })
  fixture("../src/lib/current-profile", { fetchCurrentProfile: () => b })
  for (const { path, param } of routes) await t.test(path, async () => {
    const room = param === "channelId" ? channel.id : dm.id
    const handler = modules("../src/pages/api/socket/" + path + "/index").default
    const { GET } = modules("../src/app/api/" + path + "/route")
    const operation = { content: "committed before response was lost", clientMessageId: randomUUID() }
    const broadcasts: PublicChatMessage[] = []
    async function send(body: { content: string, fileUrl?: string, clientMessageId?: string }, cold = false) {
      return handler({ method: "POST", query: { [param]: room, serverId: server.id }, body }, {
        socket: { server: { io: cold ? undefined : { to: () => ({ emit: (_event: string, message: PublicChatMessage) => broadcasts.push(message) }) } } },
        status: (code: number) => ({ json: (message: PublicChatMessage) => ({ code, message }) }),
      }) as Promise<{ code: number, message: PublicChatMessage }>
    }
    async function history(cursor?: string) {
      const response = await GET(new Request("http://fixture.invalid/?" + param + "=" + room + (cursor ? "&cursor=" + cursor : "")))
      assert.equal(response.status, 200)
      return response.json() as Promise<{ items: PublicChatMessage[], nextCursor: string | null }>
    }
    const lost = await send(operation, true)
    assert.equal(lost.code, 200)
    assert.equal((await history()).items[0].id, lost.message.id)
    const retries = await Promise.all([send(operation), send(operation)])
    assert.deepEqual(retries, [lost, lost])
    assert.equal(broadcasts.length, 0)
    assert.equal("clientMessageId" in lost.message, false)

    const parallel = { content: "parallel", clientMessageId: randomUUID() }
    const [first, retry] = await Promise.all([send(parallel), send(parallel)])
    assert.equal(first.code, 200)
    assert.deepEqual(retry, first)
    assert.deepEqual(broadcasts.map(message => message.id), [first.message.id])
    const attachment = await send({ content: "fixture.pdf", fileUrl: "https://files.example.invalid/fixture.pdf" })
    assert.equal(attachment.code, 200)
    assert.equal(attachment.message.content, "fixture.pdf")
    assert.equal(attachment.message.fileUrl, "https://files.example.invalid/fixture.pdf")

    const ids = Array.from({ length: 17 }, (_, i) => randomUUID() + "-" + i).sort().reverse()
    const tied = ids.map(id => ({ id, content: id, memberId: author.id, createdAt: new Date("2026-01-01T00:00:00Z") }))
    if (param === "channelId") await db.message.createMany({ data: tied.map(message => ({ ...message, channelId: room })) })
    else await db.directMessage.createMany({ data: tied.map(message => ({ ...message, conversationId: room })) })
    const pageOne = await history()
    const pageTwo = await history(pageOne.nextCursor!)
    assert.deepEqual([...pageOne.items, ...pageTwo.items].slice(3).map(message => message.id), ids)
    assert.equal(new Set([...pageOne.items, ...pageTwo.items].map(message => message.id)).size, 20)
    assert.equal(pageTwo.nextCursor, null, "an exact final page has no older page")
  })
})

const initial = {
  id: "m", content: "persisted", deleted: false, fileUrl: null,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  member: { id: "author", role: "GUEST", profile: { name: "Author", imageUrl: "/a" } },
} satisfies PublicChatMessage

test("a failed send stays retryable while the composer keeps the next draft", async t => {
  const axios = modules("axios").default
  const { window, document } = parseHTML('<div id="composer"></div>')
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(globalThis, { HTMLElement: window.HTMLElement })
  document.oninput = null
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  fixture("../src/components/emoji-picker", { EmojiPicker: () => null })
  const root = createRoot(document.getElementById("composer")!)
  const client = new QueryClient()
  t.after(async () => {
    await act(() => root.unmount())
    client.clear()
    for (const key of ["window", "document", "HTMLElement", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, key)
  })
  const requests: { content: string, clientMessageId?: string }[] = []
  let reject!: (error: Error) => void
  const failed = new Promise((_resolve, rejectRequest) => { reject = rejectRequest })
  t.mock.method(axios, "post", async (_url: string, body: typeof requests[number]) => {
    requests.push(body)
    return requests.length === 1 ? failed : { data: initial }
  })
  const ChatInput = modules("../src/components/chat/chat-input").default
  await act(() => root.render(createElement(QueryClientProvider, { client },
    createElement(ModalStoreProvider, {}, createElement(ChatInput, { apiUrl: "/api/socket/messages", query: { channelId: "room", serverId: "s" }, name: "room", type: "channel" })),
  )))
  const input = document.querySelector("input")!
  const type = (value: string) => act(() => {
    input.type ||= "text"
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  await type("first message")
  await act(async () => { document.querySelector("form")!.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })) })
  assert.equal(requests.length, 1)
  await type("next draft")
  await act(() => reject(Error("network")))
  assert.equal(input.value, "next draft")
  assert.match(document.getElementById("composer")!.textContent ?? "", /first message/)
  const retry = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Retry")
  assert.ok(retry)
  await act(async () => { retry.dispatchEvent(new window.Event("click", { bubbles: true })) })
  assert.deepEqual(requests, [
    { content: "first message", clientMessageId: requests[0].clientMessageId },
    { content: "first message", clientMessageId: requests[0].clientMessageId },
  ])
  assert.ok(requests[0].clientMessageId)
  assert.equal(input.value, "next draft")
  assert.doesNotMatch(document.getElementById("composer")!.textContent!, /first message/)
  assert.deepEqual(client.getQueryData(["chat:room", "receipts"]), [{ message: initial, created: true }])
})




test("reconnect fetches missed history and late edits cannot undo a newer delete", async t => {
  const { EventEmitter } = await import("node:events")
  const socket = new EventEmitter()
  const providerModule = modules.resolve("../src/components/provider/socket-provider")
  const originalProvider = modules.cache[providerModule]
  fixture("../src/components/provider/socket-provider", { useSocket: () => ({ socket, isConnected: true }) })
  t.after(() => {
    if (originalProvider) modules.cache[providerModule] = originalProvider
    else delete modules.cache[providerModule]
  })
  const { window, document } = parseHTML("<main></main>")
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  const root = createRoot(document.querySelector("main")!)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  t.after(async () => {
    await act(() => root.unmount())
    client.clear()
    for (const key of ["window", "document", "HTMLElement", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, key)
  })
  const key = "chat:room"
  const addKey = key + ":messages"
  const updateKey = addKey + ":update"
  const newer = { ...initial, id: "z", content: "sent while offline" }
  const edited = { ...initial, content: "old edit", updatedAt: "2026-01-01T00:00:01.000Z" }
  const deleted = { ...initial, content: "deleted", deleted: true, updatedAt: "2026-01-01T00:00:02.000Z" }
  let stored: PublicChatMessage[] = [initial]
  let fetches = 0
  t.mock.method(globalThis, "fetch", async () => {
    fetches++
    return Response.json({ items: stored, nextCursor: null })
  })
  const { cacheChatMessage } = modules("../src/lib/chat-history")
  const { useChatSocket } = modules("../src/hooks/use-chat-socket")
  const { useChatQuery } = modules("../src/hooks/use-chat-query")
  function Transcript() {
    useChatSocket({ queryKey: key, addKey, updateKey })
    const { messages } = useChatQuery({ queryKey: key, apiUrl: "/api/messages", paramKey: "channelId", paramValue: "room" })
    return createElement("output", null, JSON.stringify(messages))
  }
  await act(() => root.render(createElement(QueryClientProvider, { client }, createElement(Transcript))))
  await act(() => client.refetchQueries({ queryKey: [key] }))
  const messages = () => JSON.parse(document.querySelector("output")!.textContent!) as PublicChatMessage[]
  assert.deepEqual(messages(), [initial])
  const flush = () => new Promise<void>(resolve => setTimeout(resolve, 10))
  await act(async () => {
    cacheChatMessage(client, key, edited, false)
    socket.emit(updateKey, deleted)
    socket.emit(updateKey, edited)
    cacheChatMessage(client, key, edited, false)
    await flush()
  })
  assert.deepEqual(messages(), [deleted])
  await act(() => client.refetchQueries({ queryKey: [key], exact: true }))
  await act(flush)
  assert.deepEqual(messages(), [deleted], "an in-flight stale history response cannot undo a deletion")
  stored = [newer, deleted]
  const before = fetches
  await act(async () => { socket.emit("connect"); await flush() })
  assert.ok(fetches > before, "reconnect should immediately fetch history")
  await act(async () => { socket.emit(addKey, newer); await flush() })
  assert.deepEqual(messages(), [deleted, newer])
  stored = [newer, initial]
  await act(() => client.refetchQueries({ queryKey: [key], exact: true }))
  await act(flush)
  assert.deepEqual(messages(), [deleted, newer], "confirmed versions remain monotonic after receipts are reconciled")
})



test("socket provider boots a cold server after a transient error and refreshes authentication after disconnect", { timeout: 12000 }, async t => {
  const { createServer } = await import("node:http")
  const sessions = ["fixture-first", "fixture-next"]
  const authenticated: string[] = []
  fixture("@clerk/nextjs", { useAuth: () => ({ userId: "fixture", sessionId: "same-session", getToken }) })
  fixture("@clerk/nextjs/server", {
    verifyToken: async (token: string) => {
      assert.ok(sessions.includes(token))
      authenticated.push(token)
      return { sid: token, sub: "fixture", exp: Math.floor(Date.now() / 1000) + 60 }
    },
    clerkClient: async () => ({ sessions: { getSession: async () => ({ status: "active", userId: "fixture" }) } }),
  })
  fixture("../src/lib/db", { db: { profile: { findUnique: async () => ({ id: "fixture" }) } } })
  let token = sessions[0]
  const getToken = async () => token
  let bootRequests = 0
  const server = createServer((request, response) => {
    const pathname = new URL(request.url!, "http://fixture.invalid").pathname
    if (pathname !== "/api/socket/bootstrap") {
      response.writeHead(404).end()
    } else if (++bootRequests === 1) {
      response.writeHead(503).end()
    } else {
      const bootstrap = modules("../src/pages/api/socket/bootstrap").default
      bootstrap(request, response)
    }
  }) as import("node:http").Server & { io?: import("socket.io").Server }
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address() as import("node:net").AddressInfo
  const origin = "http://127.0.0.1:" + address.port
  const previous = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = origin
  t.after(() => {
    if (previous) process.env.NEXT_PUBLIC_SITE_URL = previous
    else delete process.env.NEXT_PUBLIC_SITE_URL
  })
  const { window, document } = parseHTML("<main></main>")
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  const root = createRoot(document.querySelector("main")!)
  t.after(async () => {
    await act(() => root.unmount())
    for (const key of ["window", "document", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, key)
  })
  t.after(async () => {
    if (server.io) await server.io.close()
    else await new Promise<void>(resolve => server.close(() => resolve()))
    server.closeAllConnections()
  })
  const { SocketProvider } = modules("../src/components/provider/socket-provider")
  await act(() => root.render(createElement(SocketProvider, null, null)))
  const deadline = Date.now() + 4500
  while (!authenticated.length && Date.now() < deadline) {
    await act(() => new Promise(resolve => setTimeout(resolve, 25)))
  }
  assert.deepEqual(authenticated, ["fixture-first"], "cold bootstrap must retry before authenticating")
  assert.equal(bootRequests, 2)
  const [serverSocket] = server.io!.sockets.sockets.values()
  assert.ok(serverSocket?.rooms.has("profile:fixture"))
  await act(async () => {
    if (serverSocket.conn.transport.name !== "websocket") await once(serverSocket.conn, "upgrade")
  })
  token = sessions[1]
  await act(() => {
    serverSocket.disconnect(true)
  })
  const reconnectDeadline = Date.now() + 4500
  while (authenticated.length < 2 && Date.now() < reconnectDeadline) {
    await act(() => new Promise(resolve => setTimeout(resolve, 25)))
  }
  assert.deepEqual(authenticated, sessions)
  const [reconnected] = server.io!.sockets.sockets.values()
  assert.ok(reconnected?.rooms.has("profile:fixture"))
  await act(async () => {
    if (reconnected.conn.transport.name !== "websocket") await once(reconnected.conn, "upgrade")
  })
})


test("transcript retries failed initial and older history requests", async t => {
  const { window, document } = parseHTML("<main></main>")
  Object.assign(globalThis, {
    window, document, IS_REACT_ACT_ENVIRONMENT: true,
    IntersectionObserver: class {
      observe() {}
      disconnect() {}
    },
  })
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  const root = createRoot(document.querySelector("main")!)
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } } })
  t.after(async () => {
    await act(() => root.unmount())
    client.clear()
    for (const key of ["window", "document", "IS_REACT_ACT_ENVIRONMENT", "IntersectionObserver"]) Reflect.deleteProperty(globalThis, key)
  })
  const container = ({ children }: { children: React.ReactNode }) => createElement("div", null, children)
  const viewport = ({ children, ref }: { children: React.ReactNode, ref: React.Ref<HTMLDivElement> }) =>
    createElement("div", { ref }, children)
  fixture("../src/components/ui/message-scroller", {
    MessageScrollerProvider: container, MessageScroller: container, MessageScrollerViewport: viewport,
    MessageScrollerContent: container, MessageScrollerItem: container, MessageScrollerButton: container,
  })
  fixture("../src/components/chat/chat-item", { __esModule: true,
    default: ({ content }: { content: string }) => createElement("span", null, content) })
  fixture("../src/components/chat/chat-welcome", { __esModule: true, default: () => null })
  const older = { ...initial, id: "older", content: "older history", createdAt: "2025-12-31T00:00:00.000Z" }
  const newest = { ...initial, id: "newest", content: "newly delivered", createdAt: "2026-01-02T00:00:00.000Z" }
  let latest = initial
  let failInitial = true
  let failOlder = true
  t.mock.method(globalThis, "fetch", async (path: string) => {
    const cursor = new URL(path, "http://fixture.invalid/").searchParams.get("cursor")
    if (cursor === newest.id) return Response.json({ items: [initial], nextCursor: initial.id })
    if (cursor) {
      assert.equal(cursor, initial.id)
      return failOlder ? new Response(null, { status: 503 }) : Response.json({ items: [older], nextCursor: null })
    }
    return failInitial ? new Response(null, { status: 503 }) : Response.json({ items: [latest], nextCursor: latest.id })
  })
  const ChatMessages = modules("../src/components/chat/chat-messages").default
  const fixtureProps = {
    name: "room", member: initial.member, chatId: "room", apiUrl: "/api/messages",
    socketUrl: "/api/socket/messages", socketQuery: { channelId: "room", serverId: "s" },
    paramKey: "channelId", paramValue: "room", type: "channel",
  }
  const button = (label: string) => Array.from(document.querySelectorAll("button")).find(item => item.textContent === label)
  const waitForButton = async (label: string) => {
    for (let attempt = 0; attempt < 30 && !button(label); attempt++) {
      await act(() => new Promise(resolve => setTimeout(resolve, 10)))
    }
    assert.ok(button(label), label)
    return button(label)!
  }
  const click = (target: Element) => act(() => { target.dispatchEvent(new window.Event("click", { bubbles: true })) })
  await act(() => root.render(createElement(QueryClientProvider, { client }, createElement(ChatMessages, fixtureProps))))
  const initialRetry = await waitForButton("Retry")
  failInitial = false
  await click(initialRetry)
  await click(await waitForButton("Load previous messages"))
  const olderRetry = await waitForButton("Retry loading previous messages")
  assert.match(document.querySelector("main")!.textContent!, /persisted/)
  failOlder = false
  await click(olderRetry)
  for (let attempt = 0; attempt < 30 && button("Retry loading previous messages"); attempt++) {
    await act(() => new Promise(resolve => setTimeout(resolve, 10)))
  }
  await act(() => new Promise(resolve => setTimeout(resolve, 20)))
  assert.match(document.querySelector("main")!.textContent!, /older history.*persisted/)
  latest = newest
  await act(() => client.refetchQueries({ queryKey: ["chat:room"], exact: true }))
  await act(() => new Promise(resolve => setTimeout(resolve, 20)))
  assert.match(document.querySelector("main")!.textContent!, /older history.*persisted.*newly delivered/)
})

test("catch-up stops at the loaded history boundary until fetching an older page", async t => {
  const { window, document } = parseHTML("<main></main>")
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  const { useChatQuery } = modules("../src/hooks/use-chat-query") as typeof import("../src/hooks/use-chat-query")
  const root = createRoot(document.querySelector("main")!)
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
  t.after(async () => {
    await act(() => root.unmount())
    client.clear()
    for (const key of ["window", "document", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, key)
  })
  const queryKey = "chat:paged"
  const makeRows = (high: number, low: number) => Array.from({ length: high - low + 1 }, (_, index) => {
    const id = String(high - index).padStart(3, "0")
    return { ...initial, id, content: id }
  })
  let rows = makeRows(100, 66)
  let observedCursor: string | null = null
  let requests = 0
  t.mock.method(globalThis, "fetch", async (path: string) => {
    const cursor = new URL(path, "http://fixture.invalid").searchParams.get("cursor")
    observedCursor = cursor
    requests++
    const offset = cursor ? rows.findIndex(row => row.id === cursor) + 1 : 0
    const items = rows.slice(offset, offset + 10)
    return Response.json({ items, nextCursor: offset + 10 < rows.length ? items.at(-1)!.id : null })
  })
  let fetchNextPage!: ReturnType<typeof useChatQuery>["fetchNextPage"]
  function Transcript() {
    const query = useChatQuery({ queryKey, apiUrl: "/api/messages", paramKey: "channelId", paramValue: "paged" })
    useEffect(() => { fetchNextPage = query.fetchNextPage }, [query.fetchNextPage])
    return null
  }
  type History = { pages: { items: PublicChatMessage[], nextCursor: string | null }[] }
  const loaded = () => client.getQueryData<History>([queryKey])!.pages.flatMap(page => page.items.map(row => row.id))
  const refresh = () => act(() => client.refetchQueries({ queryKey: [queryKey], exact: true }))
  await act(() => root.render(createElement(QueryClientProvider, { client }, createElement(Transcript))))
  await refresh()
  assert.deepEqual(loaded(), makeRows(100, 91).map(row => row.id))
  rows = makeRows(101, 66)
  await refresh()
  assert.deepEqual(loaded(), makeRows(101, 91).map(row => row.id))
  rows = makeRows(121, 66)
  await refresh()
  assert.deepEqual(loaded(), makeRows(121, 91).map(row => row.id))
  rows = makeRows(221, 66)
  await refresh()
  assert.deepEqual(loaded(), makeRows(221, 91).map(row => row.id))
  for (let repeat = 0; repeat < 3; repeat++) {
    const before = requests
    await refresh()
    assert.equal(requests - before, 1, "an unchanged head requires one request")
  }
  await act(() => fetchNextPage())
  assert.equal(observedCursor, "091")
  assert.deepEqual(loaded(), makeRows(221, 81).map(row => row.id))
  rows = makeRows(222, 66)
  await refresh()
  assert.deepEqual(loaded(), makeRows(222, 81).map(row => row.id))
  await act(() => fetchNextPage())
  assert.equal(observedCursor, "081")
  assert.deepEqual(loaded(), makeRows(222, 71).map(row => row.id))
  await act(() => fetchNextPage())
  assert.equal(observedCursor, "071")
  assert.deepEqual(loaded(), makeRows(222, 66).map(row => row.id))
  assert.equal(client.getQueryData<History>([queryKey])!.pages.at(-1)?.nextCursor, null)
})
