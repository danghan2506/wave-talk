import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const modules = createRequire(__filename)
function replaceModule(path: string, exports: object) {
  const id = modules.resolve(path)
  modules.cache[id] = { exports } as NodeJS.Module
}

let profile: { id: string } | null = null
const members = [
  { id: "a", role: "ADMIN", profileId: "alice" },
  { id: "b", role: "GUEST", profileId: "bob" },
  { id: "c", role: "MODERATOR", profileId: "carol" },
]
const publicMessage = {
  id: "m", content: "hello", fileUrl: null, deleted: false,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  member: { id: "b", role: "GUEST", profile: { name: "Bob", imageUrl: "/b.png" } },
}
const row = { ...publicMessage, memberId: "b", member: { ...members[1], profile: {
  ...publicMessage.member.profile, userId: "clerk-fixture", email: "fixture@example.invalid",
} } }
let reads = 0
let audience = [...members]
type Filter = {
  profileId?: string
  serverId?: string
  server?: { channels: { some: { id: string } } }
  OR?: { conversationsInitiated?: { some: { id: string } }, conversationsReceived?: { some: { id: string } } }[]
}
function matching(where: Filter) {
  const group = where.server?.channels.some.id === "channel" && (!where.serverId || where.serverId === "server")
    ? audience : audience.filter(m => where.OR?.some(condition =>
      (m.id === "a" && condition.conversationsInitiated?.some.id === "dm") ||
      (m.id === "b" && condition.conversationsReceived?.some.id === "dm")
    ))
  return group.filter(m => !where.profileId || m.profileId === where.profileId)
}
const table = {
  findMany: () => { reads++; return [row] },
  findFirst: () => ({ ...row, updatedAt: new Date(row.updatedAt) }),
  createManyAndReturn: () => [row],
  update: () => row,
  updateManyAndReturn: ({ data }: { data: { content: string, updatedAt: Date } }) => [data.updatedAt ? { ...row, ...data } : row],
}
replaceModule("../src/lib/db", { db: {
  $transaction(callback: (tx: unknown) => unknown) { return callback(this) },
  $queryRaw: (_sql: TemplateStringsArray, ...values: string[]) => {
    const scope: Filter = values.length === 3
      ? { server: { channels: { some: { id: values[1] } } }, serverId: values[2], profileId: values[0] }
      : { OR: [{ conversationsInitiated: { some: { id: values[0] } } }, { conversationsReceived: { some: { id: values[0] } } }] }
    return matching(scope).map(member => ({ ...member, leftAt: null }))
  },
  conversationAlias: { findUnique: () => null },
  profile: { findUnique: ({ where }: { where: { userId: string } }) => ({ id: where.userId }) },
  member: { findFirst: ({ where }: { where: Filter }) => matching(where)[0], findMany: ({ where }: { where: Filter }) => matching(where) },
  message: table, directMessage: table,
} })
replaceModule("../src/lib/current-profile", { fetchCurrentProfile: () => profile })
replaceModule("../src/lib/current-profile-pages", { fetchCurrentProfilePages: () => profile })

for (const [route, key, id, outside] of [
  ["messages", "channelId", "channel", "dave"],
  ["direct-messages", "conversationId", "dm", "carol"],
]) {
  test(route + " history checks membership before every page and returns only public fields", async () => {
    const { GET } = modules("../src/app/api/" + route + "/route")
    for (const cursor of ["", "&cursor=m"]) {
      const request = new Request("http://fixture.invalid/?" + key + "=" + id + cursor)
      for (const [viewer, status] of [[null, 401], [outside, 404], ["bob", 200]] as const) {
        profile = viewer ? { id: viewer } : null
        reads = 0
        const res = await GET(request)
        assert.equal(res.status, status)
        assert.equal(reads, status === 200 ? 1 : 0)
        if (status === 200) assert.deepEqual((await res.json()).items, [publicMessage])
      }
    }
  })

  test(route + " mutations use current recipients and the public response for every event", async t => {
    const edited = { ...publicMessage, content: "updated hello", updatedAt: "2026-01-01T00:00:01.000Z" }
    t.mock.method(Date, "now", () => Date.parse(edited.updatedAt))
    for (const method of ["POST", "PATCH", "DELETE"]) {
      const name = method === "POST" ? "index" : route === "messages" ? "[messageId]" : "[directMessageId]"
      const handler = modules("../src/pages/api/socket/" + route + "/" + name).default
      profile = { id: "bob" }
      audience = method === "DELETE" ? members.slice(0, 2) : [...members]
      const events: unknown[] = []
      const res = { socket: { server: { io: {
        to: (rooms: string[]) => ({ emit: (event: string, message: unknown) => events.push([rooms, event, message]) }),
      } } }, status: (code: number) => ({ json: (body: unknown) => ({ code, body }) }) }
      const expectedMessage = method === "PATCH" ? edited : publicMessage
      const req = { method, query: { [key]: id, serverId: "server", messageId: "m", directMessageId: "m" }, body: { content: expectedMessage.content } }
      const result = await handler(req, res)
      assert.deepEqual(result, { code: 200, body: expectedMessage })
      const expectedRooms = route === "messages" && method !== "DELETE" ? ["profile:alice","profile:bob","profile:carol"] : ["profile:alice","profile:bob"]
      assert.deepEqual(events, [[expectedRooms, "chat:" + id + ":messages" + (method === "POST" ? "" : ":update"), expectedMessage]])
      if (method !== "POST") {
        profile = { id: "alice" }
        const other = await handler(req, res)
        assert.equal(other.code, route === "messages" && method === "DELETE" ? 200 : 403)
      }
    }
    audience = [...members]
  })
}

test("each connection authenticates its token and resolves the current profile independently", async () => {
  const { resolveSocketIdentity } = modules("../src/lib/chat-access")
  const verify = async (token: string) => {
    if (token !== "session-one" && token !== "session-two") throw Error("invalid")
    return { sub: "clerk-alice", sid: token, exp: 3600, sts: "active" }
  }
  const lookup = async (id: string) => id === "clerk-alice" ? { id: "alice" } : null
  for (const token of ["session-one", "session-two"]) {
    assert.deepEqual(await resolveSocketIdentity(token, verify, lookup), { room: "profile:alice", expiresAt: 3600000 })
  }
  await assert.rejects(resolveSocketIdentity("invalid", verify, lookup))
  await assert.rejects(resolveSocketIdentity("session-one", verify, async () => null))
})

test("loopback sockets reauthenticate on reconnect and route messages across concurrent fixture sessions", { timeout: 10000 }, async t => {
  const { createServer } = await import("node:http")
  const { io } = await import("socket.io-client")
  const sessions = new Map([["a1", "alice"], ["a2", "alice"], ["c1", "carol"]])
  replaceModule("@clerk/nextjs/server", {
    verifyToken: async (token: string) => ({ sid: token, sub: sessions.get(token), exp: Math.floor(Date.now() / 1000) + 60 }),
    clerkClient: async () => ({ sessions: {
      getSession: async (id: string) => ({ status: sessions.has(id) ? "active" : "revoked", userId: sessions.get(id) }),
    } }),
  })
  const http = createServer()
  const res = { socket: { server: http }, end() {} }
  modules("../src/pages/api/socket/socket").default({}, res)
  const server = (http as typeof http & { io: import("socket.io").Server }).io
  t.after(() => server.close())
  http.listen(0, "127.0.0.1")
  await new Promise<void>(resolve => http.once("listening", resolve))
  const address = http.address() as import("node:net").AddressInfo
  const clients = ["a1", "a2", "c1"].map(token => io("http://127.0.0.1:" + address.port, {
    auth: { token }, path: "/api/socket/socket", addTrailingSlash: false, autoConnect: false, reconnection: false,
  }))
  t.after(() => clients.forEach(client => client.close()))
  const received = clients.map(() => [] as string[])
  await Promise.all(clients.map((client, i) => {
    client.onAny((event: string) => { if (event.startsWith("chat:")) received[i].push(event) })
    client.on("barrier", (ack: () => void) => ack())
    const connected = new Promise<void>((resolve, reject) => {
      client.once("connect", resolve)
      client.once("connect_error", reject)
    })
    client.connect()
    return connected
  }))
  const { emitChatMessage } = modules("../src/lib/chat-access")
  await emitChatMessage(server, { kind: "conversation", id: "dm" }, publicMessage, false)
  await emitChatMessage(server, { kind: "channel", id: "channel" }, publicMessage, false)
  audience = members.slice(0, 2)
  t.after(() => { audience = [...members] })
  await emitChatMessage(server, { kind: "channel", id: "channel" }, publicMessage, true)
  await server.timeout(1500).emitWithAck("barrier")
  assert.deepEqual(received, [
    ["chat:dm:messages", "chat:channel:messages", "chat:channel:messages:update"],
    ["chat:dm:messages", "chat:channel:messages", "chat:channel:messages:update"],
    ["chat:channel:messages"],
  ])
  clients[0].disconnect()
  sessions.delete("a1")
  const denied = new Promise<Error>(resolve => clients[0].once("connect_error", resolve))
  clients[0].connect()
  assert.equal((await denied).message, "Unauthorized")
})

test("a committed mutation stays successful when event delivery is unavailable", async t => {
  t.mock.method(console, "warn", () => {})
  profile = { id: "bob" }
  const handler = modules("../src/pages/api/socket/messages/index").default
  const res = {
    socket: { server: { io: { to: () => { throw Error("adapter unavailable") } } } },
    status: (code: number) => ({ json: (body: unknown) => ({ code, body }) }),
  }
  const result = await handler({ method: "POST", query: { channelId: "channel", serverId: "server" }, body: { content: "hello" } }, res)
  assert.deepEqual(result, { code: 200, body: publicMessage })
})
