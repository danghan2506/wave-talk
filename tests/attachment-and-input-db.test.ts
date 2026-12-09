import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { test } from "node:test"

const modules = createRequire(__filename)
function fixture(path: string, exports: object) {
  modules.cache[modules.resolve(path)] = { exports, loaded: true } as NodeJS.Module
}

const databaseUrl = process.env.ATTACHMENT_AND_INPUT_DATABASE_URL
test("attachment-and-input routes enforce names in PostgreSQL, including simultaneous renames", { skip: !databaseUrl }, async t => {
  const target = new URL(databaseUrl!)
  assert.equal(target.hostname, "127.0.0.1")
  assert.equal(target.port, "55439")
  assert.equal(target.pathname, "/wavetalk_attachment_and_input")
  const { PrismaClient } = await import("../src/generated/prisma/client")
  const db = new PrismaClient({ datasourceUrl: databaseUrl })
  const owner = await db.profile.create({
    data: { userId: randomUUID(), name: "Owner", imageUrl: "/owner.png", email: "owner@example.invalid" },
  })
  const peer = await db.profile.create({ data: { userId: randomUUID(), name: "Peer", imageUrl: "/peer.png", email: "peer@example.invalid" } })
  t.after(async () => {
    try { await db.profile.deleteMany({ where: { id: { in: [owner.id, peer.id] } } }) }
    finally { await db.$disconnect() }
  })
  fixture("../src/lib/db", { db })
  fixture("../src/lib/current-profile", { fetchCurrentProfile: () => owner })
  fixture("../src/lib/current-profile-pages", { fetchCurrentProfilePages: () => owner })
  const serverRoute = modules("../src/app/api/servers/route")
  const serverEditRoute = modules("../src/app/api/servers/[serverId]/route")
  const channelRoute = modules("../src/app/api/channels/route")
  const channelEditRoute = modules("../src/app/api/channels/[channeld]/route")
  const request = (method: string, path: string, body: unknown) => new Request(`http://fixture.invalid/api/${path}`, {
    method, body: JSON.stringify(body), headers: { "content-type": "application/json" },
  })
  const createServer = (name: string) => serverRoute.POST(request("POST", "servers", { name, imageUrl: "/server.png" }))
  const serverResponse = await createServer("Fixture")
  assert.equal(serverResponse.status, 200)
  const { id: serverId } = await serverResponse.json()
  const createChannel = (name: string, type = "TEXT") =>
    channelRoute.POST(request("POST", `channels?serverId=${serverId}`, { name, type }))
  const editChannel = (id: string, name: string, type = "TEXT") =>
    channelEditRoute.PATCH(request("PATCH", `channels/${id}?serverId=${serverId}`, { name, type }), {
      params: Promise.resolve({ channeld: id }),
    })
  const find = (name: string) => db.channel.findFirstOrThrow({ where: { serverId, name, type: "TEXT" } })

  await t.test("server and channel routes reject whitespace-only names", async () => {
    assert.equal((await createServer(" \t ")).status, 400)
    assert.equal((await serverEditRoute.PATCH(request("PATCH", `servers/${serverId}`, { name: "  ", imageUrl: "/server.png" }),
      { params: Promise.resolve({ serverId }) })).status, 400)
    assert.equal((await createChannel("   ")).status, 400)
    assert.equal((await createChannel(" gEnErAl ", "AUDIO")).status, 400)
    const general = await find("general")
    assert.equal((await editChannel(general.id, "new-name")).status, 404)
  })

  await t.test("same-server and same-type duplicate creates and edits return 409", async () => {
    assert.equal((await createChannel(" News ")).status, 200)
    assert.equal((await createChannel("news")).status, 409)
    assert.equal((await createChannel("news", "AUDIO")).status, 200)
    assert.equal((await createChannel("updates")).status, 200)
    const updates = await find("updates")
    assert.equal((await editChannel(updates.id, " nEwS ")).status, 409)
    assert.equal((await editChannel(updates.id, "  ")).status, 400)
  })

  await t.test("channel create and edit enforce the UTF-8 byte limit before writing", async () => {
    const name = "🎵".repeat(64)
    assert.equal((await createChannel(name + "a")).status, 400)
    assert.equal((await createChannel(` ${name} `)).status, 200)
    const channel = await find(name)
    assert.equal((await editChannel(channel.id, name + "a")).status, 400)
    assert.equal((await find(name)).id, channel.id)
  })

  await t.test("simultaneous edits targeting the same normalized name produce one success and one conflict", async () => {
    assert.equal((await createChannel("first")).status, 200)
    assert.equal((await createChannel("second")).status, 200)
    const [first, second] = await Promise.all([find("first"), find("second")])
    const responses = await Promise.all([editChannel(first.id, "Release"), editChannel(second.id, " release ")])
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409])
    assert.equal(await db.channel.count({ where: { serverId, name: { equals: "release", mode: "insensitive" } } }), 1)
  })

  await t.test("channel and DM routes reject blank text and return persisted attachment metadata on retry and history", async () => {
    const general = await find("general")
    const self = await db.member.findFirstOrThrow({ where: { serverId, profileId: owner.id } })
    const other = await db.member.create({ data: { serverId, profileId: peer.id } })
    const [memberOneId, memberTwoId] = [self.id, other.id].sort()
    const conversation = await db.conversation.create({ data: { memberOneId, memberTwoId } })
    const scopes = [
      { route: "messages", query: { serverId, channelId: general.id }, messageParam: "messageId" },
      { route: "direct-messages", query: { conversationId: conversation.id }, messageParam: "directMessageId" },
    ]
    const response = { status: (status: number) => ({ json: (body: { id: string }) => ({ status, body }) }) }
    for (const scope of scopes) {
      const send = modules("../src/pages/api/socket/" + scope.route + "/index").default
      const read = modules("../src/app/api/" + scope.route + "/route").GET
      const edit = modules("../src/pages/api/socket/" + scope.route + "/[" + scope.messageParam + "]").default
      const post = (body: unknown) => send({ method: "POST", body, query: scope.query }, response)
      assert.equal((await post({ content: " \n\t " })).status, 400)
      const text = await post({ content: "  first\nsecond  " })
      assert.equal(text.status, 200)
      assert.equal(text.body.content, "  first\nsecond  ")
      const blankEdit = await edit({
        method: "PATCH",
        body: { content: "   " },
        query: { ...scope.query, [scope.messageParam]: text.body.id },
      }, response)
      assert.equal(blankEdit.status, 400)

      const attachment = {
        content: "extensionless", fileUrl: "https://example.ufs.sh/f/opaque", fileMime: "Audio/Ogg; codecs=opus",
        clientMessageId: randomUUID(),
      }
      const first = await post(attachment)
      assert.equal(first.status, 200)
      assert.equal(first.body.fileMime, "audio/ogg")
      assert.deepEqual(await post(attachment), first)
      const query = new URLSearchParams(Object.entries(scope.query) as [string, string][])
      const history = await read(request("GET", scope.route + "?" + query, undefined))
      assert.equal(history.status, 200)
      const { items } = await history.json()
      assert.deepEqual(items.find((row: { id: string }) => row.id === first.body.id), first.body)
    }
  })
})
