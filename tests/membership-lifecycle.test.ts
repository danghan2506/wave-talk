import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { AsyncLocalStorage } from "node:async_hooks"
import { setTimeout as wait } from "node:timers/promises"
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
  let afterMemberUpdate: (() => Promise<void>) | undefined
  const routeDb = db.$extends({
    query: { member: {
      async updateMany({ args, query }) {
        const result = await query(args)
        if (result.count) await afterMemberUpdate?.()
        return result
      },
    } },
  })
  fixture("../src/lib/db", { db: routeDb })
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

  await t.test("Guest sidebar serializes only public member and server props", async () => {
    const sidebar = modules("../src/components/server-sidebar").default
    const tree = await run(guestUserId, () => sidebar({ serverId: server.id }))
    const props = JSON.stringify(tree, (key, value) => key.startsWith("_") ? undefined : value)
    assert.ok(props.includes(owner.name) && props.includes(admin.id))
    for (const secret of [owner.email, owner.userId, guestUserId, server.inviteCode, owner.id, "profileId", "inviteCode"]) {
      assert.ok(!props.includes(secret), "Guest sidebar contains a private field")
    }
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

  const membersRoute = modules("../src/app/api/members/[memberId]/route")
  const memberRequest = (method: "PATCH" | "DELETE") => new Request(request.url + "?serverId=" + server.id, {
    method, body: method === "PATCH" ? JSON.stringify({ role: "MODERATOR" }) : undefined,
  })
  const memberParams = () => ({ params: Promise.resolve({ memberId: guest!.id }) })
  const setOwnerDeparture = async (leftAt: Date | null) => {
    await db.member.update({ where: { id: admin.id }, data: { leftAt } })
  }

  await t.test("member administration distinguishes malformed requests, missing membership and database failure", async () => {
    const patch = (req: Request) => run(owner.userId, () => membersRoute.PATCH(req, memberParams()))
    const malformed = new Request(memberRequest("PATCH").url, { method: "PATCH", body: "{" })
    assert.equal((await patch(malformed)).status, 400)
    afterMemberUpdate = async () => { throw Error("Fixture persistence failure") }
    try {
      assert.equal((await patch(memberRequest("PATCH"))).status, 500)
    } finally {
      afterMemberUpdate = undefined
      await db.member.update({ where: { id: guest!.id }, data: { role: "GUEST" } })
    }
    const missing = await run(owner.userId, () => membersRoute.PATCH(memberRequest("PATCH"),
      { params: Promise.resolve({ memberId: randomUUID() }) }))
    assert.equal(missing.status, 404)
  })

  await t.test("sidebar restricts invite sharing and the management roster to authorized viewers", async () => {
    const sidebar = modules("../src/components/server-sidebar").default
    const serialized = async (userId: string) => JSON.stringify(await run(userId, () => sidebar({ serverId: server.id })),
      (key, value) => key.startsWith("_") ? undefined : value)
    const ownerProps = await serialized(owner.userId)
    assert.ok(ownerProps.includes(owner.email) && ownerProps.includes(inviteCode))
    assert.ok(!ownerProps.includes(owner.userId) && !ownerProps.includes(guestUserId))
    await db.member.update({ where: { id: guest!.id }, data: { role: "MODERATOR" } })
    try {
      const moderatorProps = await serialized(guestUserId)
      assert.ok(moderatorProps.includes(inviteCode))
      assert.ok(!moderatorProps.includes(owner.email) && !moderatorProps.includes(owner.userId))
    } finally {
      await db.member.update({ where: { id: guest!.id }, data: { role: "GUEST" } })
    }
  })

  await t.test("an inactive owner cannot change a role or kick a member", async () => {
    assert.ok(guest)
    await setOwnerDeparture(new Date())
    try {
      const statuses = []
      for (const method of ["PATCH", "DELETE"] as const) {
        const response = await run(owner.userId, () => membersRoute[method](memberRequest(method), memberParams()))
        statuses.push(response.status)
      }
      assert.deepEqual(statuses, [404, 404])
      const member = await db.member.findUniqueOrThrow({ where: { id: guest.id } })
      assert.equal(member.role, "GUEST")
      assert.equal(member.leftAt, null)
    } finally {
      await setOwnerDeparture(null)
      await db.member.update({ where: { id: guest.id }, data: { role: "GUEST", leftAt: null } })
    }
  })

  await t.test("member management withholds the roster when the owner becomes inactive before the read", async () => {
    assert.ok(guest)
    afterMemberUpdate = () => setOwnerDeparture(new Date())
    try {
      const response = await run(owner.userId, () => membersRoute.PATCH(memberRequest("PATCH"), memberParams()))
      assert.equal(response.status, 404)
      assert.equal(await response.text(), "Membership unavailable")
    } finally {
      afterMemberUpdate = undefined
      await setOwnerDeparture(null)
      await db.member.update({ where: { id: guest.id }, data: { role: "GUEST" } })
    }
  })

  await t.test("DM creation waits for an in-flight departure, then refuses to create a thread", async () => {
    assert.ok(guest)
    const guestId = guest.id
    const getOrCreate = modules("../src/lib/conversation").getOrCreateConversation
    const [memberOneId, memberTwoId] = [admin.id, guestId].sort()
    const where = { memberOneId_memberTwoId: { memberOneId, memberTwoId } }

    let releaseDeparture = () => {}
    const allowDepartureCommit = new Promise<void>(resolve => { releaseDeparture = resolve })
    let markLocked: (pid: number) => void = () => {}
    let markFailure: (error: unknown) => void = () => {}
    const locked = new Promise<number>((resolve, reject) => {
      markLocked = resolve
      markFailure = reject
    })
    const departing = db.$transaction(async tx => {
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`
      await tx.member.update({ where: { id: guestId }, data: { leftAt: new Date() } })
      markLocked(pid)
      await allowDepartureCommit
    }, { timeout: 15_000 })
    void departing.catch(markFailure)
    const departurePid = await locked
    let finishedOpening = false
    const opening = getOrCreate(admin.id, guestId) as Promise<unknown>
    void opening.then(() => { finishedOpening = true }, () => { finishedOpening = true })
    let waitedForDeparture = false
    try {
      const deadline = Date.now() + 5000
      while (!finishedOpening && Date.now() < deadline) {
        const [{ waiting }] = await db.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS (
            SELECT FROM pg_stat_activity WHERE ${departurePid}::int = ANY(pg_blocking_pids(pid))
          ) AS waiting
        `
        if (waiting) {
          waitedForDeparture = true
          break
        }
        await wait(20)
      }
    } finally {
      releaseDeparture()
      await departing
    }
    try {
      assert.equal(await opening, null)
      assert.equal(waitedForDeparture, true)
      assert.equal(await db.conversation.findUnique({ where }), null)
    } finally {
      await db.conversation.deleteMany({ where: { memberOneId, memberTwoId } })
      await db.member.update({ where: { id: guestId }, data: { leftAt: null } })
    }
  })

  for (const kind of ["channel", "dm"] as const) {
    for (const method of ["POST", "PATCH", "DELETE"] as const) {
      await t.test(kind + " " + method + " rechecks authorization after a concurrent membership change", async () => {
        assert.ok(guest)
        const guestId = guest.id
        const channel = kind === "channel"
        const moderate = channel && method === "DELETE"
        const target = channel ? guestId : admin.id
        const [memberOneId, memberTwoId] = [admin.id, guestId].sort()
        const dm = await db.conversation.upsert({
          where: { memberOneId_memberTwoId: { memberOneId, memberTwoId } },
          update: {}, create: { memberOneId, memberTwoId },
        })
        const original = { content: "original", memberId: moderate ? admin.id : guestId }
        const row = channel ? await db.message.create({ data: { ...original, channelId: voice.id } }) :
          await db.directMessage.create({ data: { ...original, conversationId: dm.id } })
        if (moderate) await db.member.update({ where: { id: guestId }, data: { role: "MODERATOR" } })
        const path = channel ? "messages" : "direct-messages"
        const handler = modules("../src/pages/api/socket/" + path + "/" +
          (method === "POST" ? "index" : channel ? "[messageId]" : "[directMessageId]")).default
        const query = { serverId: server.id, channelId: voice.id, conversationId: dm.id, directMessageId: row.id, messageId: row.id }
        const clientMessageId = randomUUID()
        let writing!: Promise<number>
        let settled = false
        let blocked = false
        try {
          await db.$transaction(async tx => {
            const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`
            await tx.member.update({ where: { id: target }, data: moderate ? { role: "GUEST" } : { leftAt: new Date() } })
            writing = run(guestUserId, () => handler({ method, query, body: { content: "raced", clientMessageId } }, {
              status: (code: number) => ({ json: () => code }),
            }))
            void writing.then(() => { settled = true })
            const deadline = Date.now() + 5000
            while (!settled && !blocked && Date.now() < deadline) {
              const [activity] = await tx.$queryRaw<{ blocked: boolean }[]>`
                SELECT EXISTS (SELECT FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pid))) AS blocked
              `
              blocked = activity.blocked
              if (!blocked) await wait(15)
            }
          }, { timeout: 15000 })
          assert.equal(await writing, moderate ? 403 : 404)
          assert.equal(blocked, true, "chat authorization waited for the membership change")
          const current = channel ? await db.message.findUniqueOrThrow({ where: { id: row.id } }) :
            await db.directMessage.findUniqueOrThrow({ where: { id: row.id } })
          assert.equal(current.content, "original")
          assert.equal(current.deleted, false)
          assert.equal(channel ? await db.message.count({ where: { clientMessageId } }) :
            await db.directMessage.count({ where: { clientMessageId } }), 0)
        } finally {
          await db.member.update({ where: { id: target }, data: { leftAt: null, ...(moderate && { role: "GUEST" }) } })
          await db.message.deleteMany({ where: { OR: [{ id: row.id }, { clientMessageId }] } })
          await db.directMessage.deleteMany({ where: { OR: [{ id: row.id }, { clientMessageId }] } })
        }
      })
    }
  }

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
