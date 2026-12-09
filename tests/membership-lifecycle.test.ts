import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { AsyncLocalStorage } from "node:async_hooks"
import { NextRequest } from "next/server"
import { TokenVerifier } from "livekit-server-sdk"
import { renderToStaticMarkup } from "react-dom/server"
import { createElement } from "react"

const modules = createRequire(__filename)
function fixture(path: string, exports: object) {
  modules.cache[modules.resolve(path)] = { exports, loaded: true } as NodeJS.Module
}

test("sign-in and sign-up keep a safe invitation destination when switching forms", async () => {
  const authWidget = (props: { forceRedirectUrl: string }) => createElement("span", { "data-destination": props.forceRedirectUrl })
  fixture("@clerk/nextjs", { SignIn: authWidget, SignUp: authWidget })
  for (const [page, otherPage] of [["sign-in", "sign-up"], ["sign-up", "sign-in"]]) {
    const component = modules(`../src/app/(auth)/(routes)/${page}/[[...${page}]]/page`).default
    const render = async (invite: string) => renderToStaticMarkup(await component({ searchParams: Promise.resolve({ invite }) }))
    const withInvite = await render("fixture-code")
    assert.match(withInvite, /data-destination="\/invite\/fixture-code"/)
    assert.match(withInvite, new RegExp(`href="/${otherPage}\\?invite=fixture-code"`))
    const unsafeInvite = await render("https://fixture.invalid")
    assert.match(unsafeInvite, /data-destination="\/"/)
    assert.match(unsafeInvite, new RegExp(`href="/${otherPage}"`))
  }
})

const databaseUrl = process.env.MEMBERSHIP_LIFECYCLE_DATABASE_URL

test("membership-lifecycle with local PostgreSQL", { skip: !databaseUrl }, async t => {
  const target = new URL(databaseUrl!)
  assert.equal(target.hostname, "127.0.0.1")
  assert.equal(target.port, "55439")
  assert.equal(target.pathname, "/wavetalk_membership_lifecycle")
  const { PrismaClient } = await import("../src/generated/prisma/client")
  const db = new PrismaClient({ datasourceUrl: databaseUrl })
  t.mock.method(console, "error", () => {})
  const owner = await db.profile.create({ data: { userId: randomUUID(), name: "Owner", imageUrl: "/o", email: "o@example.invalid" } })
  const guestUserId = randomUUID()
  const activeUser = new AsyncLocalStorage<string>()
  const run = <T>(id: string, work: () => T) => activeUser.run(id, work)
  t.after(async () => {
    try { await db.profile.deleteMany({ where: { userId: { in: [owner.userId, guestUserId] } } }) }
    finally { await db.$disconnect() }
  })
  const server = await db.server.create({ data: { name: "Fixture", imageUrl: "/s", inviteCode: randomUUID(), profileId: owner.id } })
  const admin = await db.member.create({ data: { profileId: owner.id, serverId: server.id, role: "ADMIN" } })
  const voice = await db.channel.create({ data: { name: "Fixture", type: "AUDIO", profileId: owner.id, serverId: server.id } })
  const profile = () => {
    const userId = activeUser.getStore()
    return userId ? db.profile.findUnique({ where: { userId } }) : null
  }
  fixture("../src/lib/db", { db })
  fixture("../src/lib/current-profile", { fetchCurrentProfile: profile })
  fixture("../src/lib/current-profile-pages", { fetchCurrentProfilePages: profile })
  fixture("@clerk/nextjs/server", {
    auth: () => ({ userId: activeUser.getStore() }),
    currentUser: () => activeUser.getStore() ? ({
      id: activeUser.getStore(), firstName: "Guest", lastName: "", imageUrl: "/g",
      emailAddresses: [{ emailAddress: "g@example.invalid" }],
    }) : null,
  })
  fixture("next/navigation", { redirect: (path: string) => { throw Error(path) } })
  const invitePage = modules("../src/app/(invite)/(routes)/invite/[inviteCode]/page").default
  const invite = (inviteCode: string) => invitePage({ params: Promise.resolve({ inviteCode }) })
  const serverPath = new RegExp("/servers/" + server.id)
  const inviteSettings = modules("../src/app/api/servers/[serverId]/invite-code/route")
  const serverParams = { params: Promise.resolve({ serverId: server.id }) }
  const request = new Request("http://fixture.invalid")
  let inviteCode = server.inviteCode
  let guest: { id: string } | null = null

  await t.test("valid invitations survive auth and create one profile and membership during concurrent first joins", async () => {
    await assert.rejects(invite(inviteCode), /\/sign-in\?invite=/)
    await Promise.all(Array.from({ length: 4 }, () => assert.rejects(run(guestUserId, () => invite(inviteCode)), serverPath)))
    const created = await db.profile.findUniqueOrThrow({ where: { userId: guestUserId } })
    assert.equal(await db.profile.count({ where: { userId: guestUserId } }), 1)
    const members = await db.member.findMany({ where: { profileId: created.id, serverId: server.id } })
    assert.equal(members.length, 1)
    guest = members[0]
  })

  await t.test("unknown and replaced invite codes show the invalid link state", async () => {
    const invalid = await run(guestUserId, () => invite(randomUUID()))
    assert.match(renderToStaticMarkup(invalid), /invalid or has expired/i)
    const denied = await run(guestUserId, () => inviteSettings.PATCH(request, serverParams))
    assert.equal(denied.status, 404)
    const response = await run(owner.userId, () => inviteSettings.PATCH(request, serverParams))
    assert.equal(response.status, 200)
    inviteCode = (await response.json()).inviteCode
    assert.match(renderToStaticMarkup(await run(guestUserId, () => invite(server.inviteCode))), /invalid or has expired/i)
  })

  await t.test("parallel opposite DM opens resolve one thread and both authors are retained after leave and kick", async () => {
    const guestProfile = await db.profile.upsert({
      where: { userId: guestUserId },
      create: { userId: guestUserId, name: "Guest", imageUrl: "/g", email: "g@example.invalid" },
      update: {},
    })
    guest ??= await db.member.create({ data: { profileId: guestProfile.id, serverId: server.id } })
    const getOrCreate = modules("../src/lib/conversation").getOrCreateConversation
    const threads = await Promise.all([getOrCreate(admin.id, guest.id), getOrCreate(guest.id, admin.id)])
    assert.ok(threads[0])
    assert.equal(threads[1]?.id, threads[0].id)
    const conversationId = threads[0].id as string
    const channelMessage = await db.message.create({ data: { memberId: guest.id, channelId: voice.id, content: "Guest channel history" } })
    const oldConversationId = randomUUID()
    await db.conversationAlias.create({ data: { id: oldConversationId, conversationId } })
    const oldMemberId = randomUUID()
    await db.membershipAlias.create({ data: { id: oldMemberId, memberId: guest.id } })
    fixture("../src/components/chat/chat-header", { __esModule: true, default: () => null })
    fixture("../src/components/chat/chat-messages", { __esModule: true, default: (props: { member: object }) => createElement("span", null, JSON.stringify(props.member)) })
    fixture("../src/components/chat/chat-input", { __esModule: true, default: () => "DM COMPOSER" })
    const dmPage = modules("../src/app/(main)/(routes)/servers/[serverId]/conversations/[memberId]/page").default
    const renderDM = (memberId: string) => dmPage({ params: Promise.resolve({ serverId: server.id, memberId }) })
    await assert.rejects(run(owner.userId, () => renderDM(oldMemberId)), new RegExp("/conversations/" + guest.id))
    assert.match(renderToStaticMarkup(await run(owner.userId, () => renderDM(guest!.id))), /DM COMPOSER/)
    const messages = await Promise.all([admin.id, guest.id].map(memberId => db.directMessage.create({
      data: { memberId, conversationId, content: memberId },
    })))
    const { GET: token } = modules("../src/app/api/token/route")
    const { GET: readDM } = modules("../src/app/api/direct-messages/route")
    const { GET: readChannel } = modules("../src/app/api/messages/route")
    const { PATCH: leave } = modules("../src/app/api/servers/[serverId]/leave/route")
    const { DELETE: kick } = modules("../src/app/api/members/[memberId]/route")
    const { emitChatMessage } = modules("../src/lib/chat-access")
    const postDM = modules("../src/pages/api/socket/direct-messages/index").default
    const editDM = modules("../src/pages/api/socket/direct-messages/[directMessageId]").default
    const postChannel = modules("../src/pages/api/socket/messages/index").default
    const event = modules("../src/lib/chat-message").publicChatMessage(await db.message.findUniqueOrThrow({
      where: { id: channelMessage.id }, include: { member: { include: { profile: true } } },
    }))
    const postResponse = { status: (status: number) => ({ json: () => status }) }
    process.env.LIVEKIT_API_KEY = "fixture-key"
    process.env.LIVEKIT_API_SECRET = "fixture-secret"
    process.env.NEXT_PUBLIC_LIVEKIT_URL = "wss://fixture.invalid"
    const voiceToken = new NextRequest("http://fixture.invalid/?kind=channel&room=" + voice.id)
    const dmToken = new NextRequest("http://fixture.invalid/?kind=conversation&room=" + conversationId)
    const dmRequest = new Request("http://fixture.invalid/?conversationId=" + oldConversationId)
    const channelRequest = new Request("http://fixture.invalid/?channelId=" + voice.id)
    const previousToken = await run(guestUserId, () => token(voiceToken))
    assert.equal(previousToken.status, 200)
    const { token: jwt } = await previousToken.json()
    const verifier = new TokenVerifier("fixture-key", "fixture-secret")
    const { exp } = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString())
    assert.ok(exp > Math.floor(Date.now() / 1000))
    for (const remove of [
      () => run(guestUserId, () => leave(request, serverParams)),
      () => run(owner.userId, () => kick(new Request(request.url + "?serverId=" + server.id), {
        params: Promise.resolve({ memberId: guest!.id }),
      })),
    ]) {
      assert.equal((await remove()).status, 200)
      assert.equal((await run(guestUserId, () => token(voiceToken))).status, 404)
      assert.equal((await verifier.verify(jwt)).video?.room, "channel:" + voice.id)
      assert.equal((await run(guestUserId, () => readChannel(channelRequest))).status, 404)
      assert.equal((await run(guestUserId, () => readDM(dmRequest))).status, 404)
      assert.equal(await run(guestUserId, () => postChannel({
        method: "POST", query: { channelId: voice.id, serverId: server.id }, body: { content: "Denied" },
      }, postResponse)), 404)
      for (const method of ["PATCH", "DELETE"]) {
        assert.equal(await run(owner.userId, () => editDM({
          method, query: { conversationId: oldConversationId, directMessageId: messages[0].id },
          body: { content: "Denied edit" },
        }, postResponse)), 404)
      }
      assert.equal((await run(owner.userId, () => token(dmToken))).status, 404)
      assert.equal(await run(owner.userId, () => postDM({
        method: "POST", query: { conversationId }, body: { content: "new DM" },
      }, postResponse)), 404)
      const deliveries: string[][] = []
      await emitChatMessage({
        to: (rooms: string[]) => ({ emit: () => deliveries.push(rooms) }),
      }, { kind: "channel", id: voice.id }, event, false)
      assert.deepEqual(deliveries, [["profile:" + owner.id]])
      const dmMarkup = renderToStaticMarkup(await run(owner.userId, () => renderDM(guest!.id)))
      assert.match(dmMarkup, /This conversation is read-only/)
      assert.doesNotMatch(dmMarkup, /DM COMPOSER|profileId|userId|email/)
      const readOnly = await run(owner.userId, () => readDM(dmRequest))
      assert.equal(readOnly.status, 200)
      assert.deepEqual(new Set((await readOnly.json()).items.map((item: { id: string }) => item.id)), new Set(messages.map(item => item.id)))
      assert.equal((await db.message.findUnique({ where: { id: channelMessage.id } }))?.memberId, guest.id)
      await assert.rejects(run(guestUserId, () => invite(inviteCode)), serverPath)
      assert.equal((await db.member.findFirst({ where: { serverId: server.id, profileId: guestProfile.id } }))?.id, guest.id)
      assert.equal((await run(guestUserId, () => readDM(dmRequest))).status, 200)
    }
  })
})
