import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import { NextRequest } from "next/server"
import { parseHTML } from "linkedom"
import { createElement, act, type ReactNode } from "react"
import { createRoot } from "react-dom/client"

const modules = createRequire(__filename)
function fixture(path: string, exports: object) {
  modules.cache[modules.resolve(path)] = { exports, loaded: true } as NodeJS.Module
}

const profiles = ["first", "second", "third"].map(id => ({ id, name: "Mai", imageUrl: "/" + id }))
let signedIn: string | null = null
let clerkUser = { id: "new", firstName: null as string | null, lastName: null as string | null,
  imageUrl: "/new", emailAddresses: [{ emailAddress: "private@example.invalid" }] }
const { createRouteMatcher } = modules("@clerk/nextjs/server")
fixture("@clerk/nextjs/server", {
  auth: () => ({ userId: signedIn }), currentUser: () => clerkUser,
  clerkMiddleware: (handler: unknown) => handler, createRouteMatcher,
})
fixture("../src/lib/db", { db: {
  conversationAlias: { findUnique: () => null },
  profile: {
    findUnique: ({ where }: { where: { userId: string } }) => profiles.find(p => p.id === where.userId),
    upsert: ({ create }: { create: { name: string } }) => create,
  },
  channel: { findUnique: ({ where }: { where: { id: string } }) => {
    const type = ({ voice: "AUDIO", video: "VIDEO", text: "TEXT" } as Record<string, string>)[where.id]
    return type && { id: where.id, type, serverId: "server" }
  } },
  member: { findFirst: ({ where }: { where: {
    profileId: string, serverId?: string, server?: { channels: { some: { id: string } } },
    OR?: Array<{ conversationsInitiated?: { some: { id: string } }, conversationsReceived?: { some: { id: string } } }>
  } }) => {
    const channel = where.server?.channels.some.id
    const dm = where.OR?.some(filter => (filter.conversationsInitiated || filter.conversationsReceived)?.some.id === "dm")
    if ((channel && ["video", "text", "voice"].includes(channel) || dm) && ["first", "second"].includes(where.profileId)) return { id: "member" }
    return null
  } }
} })
const issued: { options: Record<string, unknown>, grant: Record<string, unknown> }[] = []
fixture("livekit-server-sdk", { AccessToken: class {
  grant = {}
  constructor(_key: string, _secret: string, readonly options: Record<string, unknown>) {}
  addGrant(grant: object) { this.grant = grant }
  toJwt() { issued.push({ options: this.options, grant: this.grant }); return "fixture-token" }
} })
process.env.LIVEKIT_API_KEY = "fixture"
process.env.LIVEKIT_API_SECRET = "fixture"
process.env.NEXT_PUBLIC_LIVEKIT_URL = "wss://fixture.invalid"

test("room-access grants five-minute scoped joins to authenticated channel and DM members", async () => {
  const { GET } = modules("../src/app/api/token/route")
  for (const [kind, id] of [["channel", "voice"], ["channel", "video"], ["conversation", "dm"]]) {
    for (const profile of profiles.slice(0, 2)) {
      signedIn = profile.id
      const response = await GET(new NextRequest("http://fixture.invalid/?kind=" + kind + "&room=" + id))
      assert.equal(response.status, 200)
      assert.equal(response.headers.get("cache-control"), "no-store")
      assert.deepEqual(await response.json(), { token: "fixture-token" })
      const token = issued.at(-1)!
      assert.equal(token.options.identity, profile.id)
      assert.equal(token.options.name, "Mai")
      assert.deepEqual(JSON.parse(String(token.options.metadata)), { imageUrl: profile.imageUrl })
      assert.equal(token.options.ttl, "5m")
      assert.equal(token.grant.room, kind + ":" + id)
      assert.equal(token.grant.roomJoin, true)
    }
  }
})

test("room-access returns uncached JSON without issuing a token for unavailable rooms", async () => {
  const { GET } = modules("../src/app/api/token/route")
  const before = issued.length
  for (const [viewer, kind, room, status] of [
    [null, "channel", "voice", 401], ["third", "channel", "voice", 404],
    ["first", "channel", "text", 404], ["first", "channel", "absent", 404],
    ["third", "conversation", "dm", 404], ["first", "conversation", "absent", 404],
    ["first", "unknown", "dm", 400],
  ] as const) {
    signedIn = viewer
    const response = await GET(new NextRequest("http://fixture.invalid/?kind=" + kind + "&room=" + room))
    assert.equal(response.status, status)
    assert.equal(response.headers.get("cache-control"), "no-store")
    const data = await response.json()
    assert.equal(typeof data.error, "string")
    assert.equal(data.token, undefined)
    assert.equal(issued.length, before)
  }
})

test("profile creation stores partial Clerk names and a public fallback for nameless accounts", async () => {
  const { initialProfile } = modules("../src/lib/initial-profile")
  for (const [firstName, lastName, expected] of [
    ["Mai", null, "Mai"], [null, "Pham", "Pham"], ["Mai", "Pham", "Mai Pham"], [null, null, "Participant"],
  ] as const) {
    clerkUser = { ...clerkUser, firstName, lastName }
    assert.equal((await initialProfile()).name, expected)
  }
})

test("room-access handles legacy missing-name markers and retains ordinary display names", async t => {
  const { GET } = modules("../src/app/api/token/route")
  const profile = profiles[0]
  const original = profile.name
  t.after(() => { profile.name = original })
  signedIn = profile.id
  for (const [saved, expected] of [
    ["Mai null", "Mai"], ["null Mai", "Mai"], ["null null", "Participant"],
    ["Mai Null", "Mai Null"], ["Mai null Anh", "Mai null Anh"], ["nullified", "nullified"],
  ]) {
    profile.name = saved
    const response = await GET(new NextRequest("http://fixture.invalid/api/token?kind=channel&room=voice"))
    assert.equal(response.status, 200)
    assert.equal(issued.at(-1)!.options.name, expected)
  }
})

test("the exact token endpoint owns signed-out JSON errors while adjacent routes stay protected", async () => {
  const proxy = modules("../src/proxy").default
  const { GET } = modules("../src/app/api/token/route")
  signedIn = null
  const auth = { protect: () => { throw Error("Clerk protection") } }
  const request = new NextRequest("http://fixture.invalid/api/token?kind=channel&room=voice")
  await proxy(auth, request)
  const response = await GET(request)
  assert.equal(response.status, 401)
  assert.equal(response.headers.get("cache-control"), "no-store")
  assert.deepEqual(await response.json(), { error: "Unauthorized" })
  for (const path of ["/api/token/details", "/api/tokens", "/api/messages"]) {
    await assert.rejects(proxy(auth, new NextRequest("http://fixture.invalid" + path)), /Clerk protection/)
  }
})

test("Docker exposes the public call URL before the frontend build and keeps credentials at runtime", () => {
  const build = readFileSync("Dockerfile", "utf8").split("RUN npm run build")[0]
  assert.match(build, /^ARG NEXT_PUBLIC_LIVEKIT_URL\s*$/m)
  assert.match(build, /^ENV NEXT_PUBLIC_LIVEKIT_URL=\$\{NEXT_PUBLIC_LIVEKIT_URL\}/m)
  assert.doesNotMatch(build, /LIVEKIT_API_(KEY|SECRET)/)
  assert.match(readFileSync("README.md", "utf8"), /--build-arg NEXT_PUBLIC_LIVEKIT_URL=/)
})

test("room components recover from token, connection, and device failures and cancel stale fetches", async t => {
  const { window } = parseHTML("<html><body></body></html>")
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  fixture("@livekit/components-styles", {})
  fixture("@clerk/nextjs", { useUser: () => ({ user: { firstName: "Mai" } }) })
  fixture("livekit-client", { Room: class {}, Track: { Source: { Microphone: "mic", Camera: "camera" } } })
  const participant = { identity: "private-id", name: "Mai", metadata: "{}" }
  type Events = { children: ReactNode, token: string, onConnected(): void, onDisconnected(): void, onError(error: Error): void, onMediaDeviceFailure(): void }
  let events: Events
  fixture("@livekit/components-react", {
    LiveKitRoom: (props: Events) => { events = props; return props.children },
    useParticipants: () => [participant], useLocalParticipant: () => ({ localParticipant: participant }),
    useTracks: () => [], GridLayout: () => null, ParticipantTile: () => null, RoomAudioRenderer: () => null, TrackToggle: () => null,
    DisconnectButton: () => null, VideoConference: () => createElement("div", {}, "Conference"),
  })
  const requests: { url: string, signal?: AbortSignal | null, resolve(res: Response): void }[] = []
  t.mock.method(globalThis, "fetch", (url: string, init?: RequestInit) =>
    new Promise<Response>(resolve => requests.push({ url, signal: init?.signal, resolve })))
  for (const [file, kind] of [["audio-room", "channel"], ["video-room", "channel"], ["media-room", "conversation"]]) {
    const Component = modules("../src/components/" + file).default
    const container = window.document.createElement("div")
    window.document.body.appendChild(container)
    const root = createRoot(container)
    const render = (chatId: string) => act(() => root.render(createElement(Component, { chatId, video: true, audio: true })))
    const reply = (data: object, status = 200) => act(async () => requests.at(-1)!.resolve(Response.json(data, { status })))
    const retry = () => act(() => container.querySelector("button")!.click())
    await render("previous")
    assert.match(container.textContent!, /requesting|loading.*token/i)
    const previous = requests.at(-1)!
    await render("current")
    assert.equal(previous.signal?.aborted, true)
    const params = new URL(requests.at(-1)!.url, "http://fixture.invalid").searchParams
    assert.equal(params.get("room"), "current")
    assert.equal(params.get("kind"), kind)
    await act(async () => previous.resolve(Response.json({ token: "stale" })))
    assert.match(container.textContent!, /requesting|loading.*token/i)
    await reply({ error: "Unavailable" }, 503)
    assert.match(container.textContent!, /retry/i)
    await retry()
    await reply({})
    assert.match(container.textContent!, /retry/i)
    await retry()
    await reply({ token: "fresh" })
    assert.equal(events!.token, "fresh")
    assert.match(container.textContent!, /connecting/i)
    await act(() => events.onDisconnected())
    assert.match(container.textContent!, /unable to connect/i)
    await retry()
    await reply({ token: "fresh-after-disconnect" })
    await act(() => events.onError(new Error("Connection failed")))
    assert.match(container.textContent!, /retry/i)
    await retry()
    await reply({ token: "permission-required" })
    await act(() => events.onMediaDeviceFailure())
    assert.match(container.textContent!, /permissions.*retry/i)
    await retry()
    await reply({ token: "another" })
    await act(() => events.onConnected())
    if (file === "audio-room") {
      assert.match(container.textContent!, /Mai/)
      assert.doesNotMatch(container.textContent!, /private-id/)
    }
    await act(() => events.onMediaDeviceFailure())
    const connectedText = file === "audio-room" ? /Voice Connected/ : file === "video-room" ? /Video Call/ : /Conference/
    assert.match(container.textContent!, connectedText)
    assert.match(container.querySelector('[role="status"]')?.textContent ?? "", /screen-sharing permissions/)
    const dismiss = [...container.querySelectorAll("button")].find(button => button.textContent === "Dismiss")
    assert.ok(dismiss)
    await act(() => dismiss.click())
    assert.equal(container.querySelector('[role="status"]'), null)
    assert.match(container.textContent!, connectedText)
    await act(() => events.onError(Object.assign(new Error("Denied"), { name: "NotAllowedError" })))
    assert.match(container.querySelector('[role="status"]')?.textContent ?? "", /permissions/)
    assert.match(container.textContent!, connectedText)
    await act(() => events.onDisconnected())
    assert.match(container.textContent!, /disconnected/i)
    await retry()
    await reply({ token: "rapid-transition" })
    await act(() => { events.onConnected(); events.onDisconnected() })
    assert.match(container.textContent!, /disconnected/i)
    assert.match(container.textContent!, /retry/i)
    await act(() => root.unmount())
  }
})
