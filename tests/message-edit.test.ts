import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { act, createElement, type ReactNode } from "react"
import { parseHTML } from "linkedom"
import type { PublicChatMessage } from "../src/lib/chat-message"

import { ModalStoreProvider } from "../src/hooks/use-modal-store"

const modules = createRequire(__filename)
function fixture(path: string, exports: object) {
  modules.cache[modules.resolve(path)] = { exports, loaded: true } as NodeJS.Module
}

const original = "hello  "
const createdAt = "2026-01-01T00:00:00.000Z"
const author = { id: "author", role: "GUEST" as const, profile: { name: "Author", imageUrl: "/author.png" } }
const reader = { id: "reader", role: "GUEST" as const, profile: { name: "Reader", imageUrl: "/reader.png" } }
const routes = [
  { type: "channel", path: "messages", param: "channelId", id: "room", key: "messageId" },
  { type: "conversation", path: "direct-messages", param: "conversationId", id: "dm", key: "directMessageId" },
] as const
type Route = (typeof routes)[number]
const initial: PublicChatMessage = {
  id: "message", content: original, deleted: false, fileUrl: null,
  createdAt, updatedAt: createdAt, member: author,
}
type Row = Omit<PublicChatMessage, "createdAt" | "updatedAt"> & {
  createdAt: Date, updatedAt: Date, memberId: string
}
type Filter = Partial<Row> & { channelId?: string, conversationId?: string }
type Write = { where: Filter, data: Partial<Row> }
let row: Row
let writes: number
let writeAttempts: number
let profile: string | null
let onEvent: (message: PublicChatMessage) => void
let beforeWrite: (() => void) | undefined
const events: [string[], string, PublicChatMessage][] = []
function reset() {
  row = { ...initial, createdAt: new Date(createdAt), updatedAt: new Date(createdAt), memberId: author.id }
  writes = 0
  writeAttempts = 0
  profile = author.id
  events.length = 0
  onEvent = () => {}
  beforeWrite = undefined
}
function matching(where: Filter) {
  return Object.entries(where).every(([key, wanted]) => {
    const value = { ...row, channelId: "room", conversationId: "dm" }[key as keyof Filter]
    return wanted instanceof Date ? value instanceof Date && value.getTime() === wanted.getTime() : value === wanted
  })
}
function write({ where, data }: Write) {
  writeAttempts++
  beforeWrite?.()
  beforeWrite = undefined
  if (!matching(where)) return []
  writes++
  row = { ...row, updatedAt: new Date(row.updatedAt.getTime() + 1000), ...data }
  return [{ ...row }]
}
const table = {
  findFirst: ({ where }: { where: Filter }) => matching(where) ? { ...row } : null,
  updateManyAndReturn: write,
  update: (args: Write) => {
    const [updated] = write(args)
    if (!updated) throw Error("Record was not found")
    return updated
  },
}
fixture("../src/lib/db", { db: {
  $transaction(callback: (tx: unknown) => unknown) { return callback(this) },
  $queryRaw: () => [author, reader].map(member => ({ ...member, profileId: member.id, leftAt: null })),
  conversationAlias: { findUnique: () => null },
  message: table, directMessage: table,
  member: { findFirst: () => profile === author.id ? author : profile === reader.id ? reader : null,
    findMany: () => [{ profileId: author.id }, { profileId: reader.id }] },
} })
fixture("../src/lib/current-profile-pages", { fetchCurrentProfilePages: () => profile ? { id: profile } : null })

function patch(route: Route, content: string, expectedUpdatedAt?: string) {
  const handler = modules("../src/pages/api/socket/" + route.path + "/[" + route.key + "]").default
  const res = {
    socket: { server: { io: { to: (rooms: string[]) => ({
      emit: (event: string, message: PublicChatMessage) => {
        events.push([rooms, event, message])
        onEvent(message)
      },
    }) } } },
    status: (code: number) => ({ json: (body: unknown) => ({ code, body }) }),
  }
  return handler({ method: "PATCH", query: { [route.param]: route.id, [route.key]: row.id, serverId: "server" },
    body: expectedUpdatedAt === undefined ? { content } : { content, expectedUpdatedAt } }, res) as Promise<{
      code: number, body: PublicChatMessage,
    }>
}

for (const route of routes) {
  test(route.path + " PATCH leaves identical text and its timestamp intact after checking permission", async () => {
    reset()
    profile = reader.id
    assert.equal((await patch(route, original)).code, 403)
    profile = author.id
    assert.deepEqual(await patch(route, original), { code: 200, body: initial })
    assert.equal(writes, 0)
    assert.equal(writeAttempts, 0)
    assert.deepEqual(events, [])
  })

  test(route.path + " PATCH writes and emits once for concurrent saves of identical new text", async () => {
    reset()
    const [first, retry] = await Promise.all([patch(route, "hello", createdAt), patch(route, "hello", createdAt)])
    assert.equal(first.code, 200)
    assert.equal(first.body.content, "hello")
    assert.notEqual(first.body.updatedAt, createdAt)
    assert.deepEqual(retry, first)
    assert.equal(writes, 1)
    assert.deepEqual(events, [[["profile:author", "profile:reader"], "chat:" + route.id + ":messages:update", first.body]])
    const attemptsBeforeRetry = writeAttempts
    assert.deepEqual(await patch(route, "hello", createdAt), first)
    assert.equal(writeAttempts, attemptsBeforeRetry)
    assert.equal(writes, 1)
    assert.equal(events.length, 1)
  })

  test(route.path + " PATCH preserves a newer edit on both stale-version and concurrent writes", async () => {
    reset()
    const [first, conflict] = await Promise.all([patch(route, "new", createdAt), patch(route, "stale", createdAt)])
    assert.equal(first.code, 200)
    assert.equal(conflict.code, 409)
    assert.equal((await patch(route, "stale", createdAt)).code, 409)
    assert.equal(row.content, "new")
    assert.equal(writes, 1)
    assert.equal(events.length, 1)
  })

  test(route.path + " PATCH cannot edit a deleted message", async () => {
    reset()
    beforeWrite = () => { row = { ...row, deleted: true, content: "This message has been deleted." } }
    assert.equal((await patch(route, "new", createdAt)).code, 404)
    assert.equal((await patch(route, row.content)).code, 404)
    assert.equal(writes, 0)
    assert.deepEqual(events, [])
  })
}

fixture("next/navigation", { useParams: () => ({ serverId: "server" }), useRouter: () => ({ push() {} }) })
fixture("../src/components/action-tooltip", { __esModule: true,
  default: ({ label, children }: { label: string, children: ReactNode }) =>
    createElement("span", { "data-tooltip": label }, children),
})

// Exercise the editor through the menu action without Radix positioning and portals in LinkeDOM.
const renderChildren = ({ children }: { children: ReactNode }) => children
fixture("../src/components/ui/dropdown-menu", {
  DropdownMenu: renderChildren,
  DropdownMenuTrigger: renderChildren,
  DropdownMenuContent: renderChildren,
  DropdownMenuItem: ({ children, onSelect }: { children: ReactNode, onSelect: () => void }) =>
    createElement("button", { type: "button", role: "menuitem", onClick: onSelect }, children),
})

for (const route of routes) {
  test(route.path + " editor cancels a draft without sending a PATCH", async t => {
    reset()
    const ui = await mountEditor(t, route)
    await ui.open()
    await ui.typeText("Discard this draft")
    assert.equal(ui.input()!.value, "Discard this draft")

    await ui.cancel()
    assert.equal(ui.input(), null)
    assert.match(ui.authorView.textContent!, /hello  /)
    assert.equal(ui.requests.length, 0)

    await ui.open()
    assert.equal(ui.input()!.value, original)
  })

  test(route.path + " editor closes unchanged Save or Enter without a PATCH and keeps the edited label", async t => {
    reset()
    const ui = await mountEditor(t, route)
    await ui.open()
    await ui.submit("Save")
    assert.ok(!ui.input(), "The editor should close after submitting")
    assert.equal(ui.requests.length, 0)
    assert.doesNotMatch(ui.authorView.textContent!, /\(edited\)/)

    await ui.open()
    await ui.typeText("changed")
    assert.equal(ui.input()?.value, "changed")
    await ui.typeText(original)
    await ui.submit("Enter")
    assert.ok(!ui.input(), "The editor should close after submitting")
    assert.equal(ui.requests.length, 0)

    await ui.publish({ ...initial, updatedAt: "2026-01-01T00:00:01.000Z" })
    await ui.open()
    await ui.submit("Save")
    assert.ok(!ui.input(), "The editor should close after submitting")
    assert.equal(ui.requests.length, 0)
    assert.match(ui.authorView.textContent!, /\(edited\)/)
  })

  test(route.path + " editor preserves LF, CRLF and CR line breaks after a change is undone", async t => {
    reset()
    const ui = await mountEditor(t, route)
    for (const content of ["one\ntwo", "one\r\ntwo", "one\rtwo"]) {
      await ui.publish({ ...initial, content, updatedAt: "2026-01-01T00:00:01.000Z" })
      await ui.open()
      assert.equal(ui.input()?.tagName, "TEXTAREA")
      assert.equal(ui.input()?.value, "one\ntwo")
      await ui.typeText("changed")
      await ui.typeText("one\ntwo")
      await ui.submit("Save")
      assert.ok(!ui.input(), "The editor should close after submitting")
      assert.equal(ui.requests.length, 0)
      assert.match(ui.authorView.textContent!, /\(edited\)/)
    }
  })

  test(route.path + " editor uses plain Enter to save, Shift+Enter for a newline, and respects IME composition", async t => {
    reset()
    const ui = await mountEditor(t, route)
    await ui.open()
    await ui.typeText("one")
    assert.equal(await ui.enter({ shiftKey: true }), true)
    await ui.typeText("one\ntwo")
    await ui.enter({ isComposing: true })
    await ui.enter({ keyCode: 229 })
    assert.equal(ui.input()?.value, "one\ntwo")
    assert.equal(ui.requests.length, 0)
    await ui.submit("Enter")
    assert.ok(!ui.input(), "The editor should close after submitting")
    assert.deepEqual(ui.requests, [{ content: "one\ntwo", expectedUpdatedAt: createdAt }])
  })

  test(route.path + " editor publishes a real edit to both sessions and keeps failed drafts available", async t => {
    reset()
    const ui = await mountEditor(t, route)
    await ui.open()
    await ui.typeText("changed")
    ui.fail(503)
    await ui.submit("Save")
    assert.equal(ui.input()?.value, "changed")
    assert.match(ui.authorView.querySelector('[role="alert"]')?.textContent ?? "", /save/i)
    assert.equal(writes, 0)

    await ui.submit("Enter")
    assert.ok(!ui.input(), "The editor should close after submitting")
    assert.deepEqual(ui.requests, [{ content: "changed", expectedUpdatedAt: createdAt }, { content: "changed", expectedUpdatedAt: createdAt }])
    for (const view of [ui.authorView, ui.readerView]) {
      assert.match(view.textContent!, /changed.*\(edited\)/)
    }
    assert.equal(writes, 1)
    assert.equal(events.length, 1)
  })

  test(route.path + " editor keeps the draft and reports a concurrent edit", async t => {
    reset()
    const ui = await mountEditor(t, route)
    await ui.open()
    await ui.typeText("my draft")
    await ui.publish({ ...initial, content: "remote edit", updatedAt: "2026-01-01T00:00:01.000Z" })
    assert.equal(ui.input()?.value, "my draft")
    await ui.submit("Save")
    assert.match(ui.authorView.querySelector('[role="alert"]')?.textContent ?? "", /another|conflict/i)
    assert.equal(ui.input()?.value, "my draft")
    assert.equal(ui.requests.length, 0)
  })

  test(route.path + " editor preserves a draft when the server detects a newer edit", async t => {
    reset()
    const ui = await mountEditor(t, route)
    await ui.open()
    await ui.typeText("my draft")
    ui.fail(409)
    await ui.submit("Save")
    assert.match(ui.authorView.querySelector('[role="alert"]')?.textContent ?? "", /another|conflict/i)
    assert.equal(ui.input()?.value, "my draft")
    assert.equal(ui.requests.length, 1)
  })
}

async function mountEditor(t: import("node:test").TestContext, route: Route) {
  const ChatItem = modules("../src/components/chat/chat-item").default
  const { window } = parseHTML("<html><body><main></main><aside></aside></body></html>")
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const authorView = window.document.querySelector("main")!
  const readerView = window.document.querySelector("aside")!
  window.document.oninput = null
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  const roots = [createRoot(authorView), createRoot(readerView)]
  const render = (message: PublicChatMessage) => {
    roots.forEach((root, i) => root.render(createElement(ModalStoreProvider, {}, createElement(ChatItem, {
      ...message, type: route.type, timestamps: "Jan 1", currentMember: i ? reader : author,
      isUpdated: message.createdAt !== message.updatedAt, socketUrl: "/api/socket/" + route.path,
      socketQuery: { [route.param]: route.id, serverId: "server" },
    }))))
  }
  onEvent = render
  const requests: { content: string, expectedUpdatedAt?: string }[] = []
  let failure: number | undefined
  t.mock.method(modules("axios"), "patch", async (url: string, data: (typeof requests)[number]) => {
    requests.push(data)
    assert.equal(new URL(url, "http://test.invalid").pathname, "/api/socket/" + route.path + "/" + row.id)
    if (failure) {
      const status = failure
      failure = undefined
      throw new (modules("axios").AxiosError)("Editing failed", undefined, undefined, undefined, { status })
    }
    const result = await patch(route, data.content, data.expectedUpdatedAt)
    assert.equal(result.code, 200)
    return { data: result.body }
  })
  await act(() => render(initial))
  t.after(async () => {
    await act(() => roots.forEach(root => root.unmount()))
    Reflect.deleteProperty(globalThis, "window")
    Reflect.deleteProperty(globalThis, "document")
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT")
  })
  await act(() => render(initial))
  const input = () => authorView.querySelector("textarea") ?? authorView.querySelector("input")
  const enter = (keys: { shiftKey?: boolean, isComposing?: boolean, keyCode?: number } = {}) => {
    const node = input()!
    const form = authorView.querySelector("form")!
    const button = form.querySelector("button")!
    const submit = () => {
      const event = new window.Event("submit", { bubbles: true, cancelable: true })
      Object.defineProperty(event, "submitter", { value: button })
      form.dispatchEvent(event)
    }
    // LinkeDOM lacks requestSubmit and the implicit submit action of a single-line input.
    form.requestSubmit = submit
    if (!node.form) Object.defineProperty(node, "form", { value: form, configurable: true })
    const trigger = new window.Event("keydown", { bubbles: true, cancelable: true })
    for (const [key, value] of Object.entries({ key: "Enter", ...keys })) {
      Object.defineProperty(trigger, key, { value })
    }
    const allowed = node.dispatchEvent(trigger)
    if (allowed && node instanceof window.HTMLInputElement && !keys.shiftKey && !keys.isComposing) submit()
    return allowed
  }
  return {
    authorView, readerView, requests, input,
    fail: (status: number) => { failure = status },
    publish: (message: PublicChatMessage) => act(() => render(message)),
    open: () => act(() => {
      const item = [...authorView.querySelectorAll('[role="menuitem"]')].find(item => item.textContent?.trim() === "Edit message")
      assert.ok(item)
      item.dispatchEvent(new window.Event("click", { bubbles: true }))
    }),
    cancel: () => act(() => {
      const button = authorView.querySelector('form button[type="button"]')
      assert.equal(button?.textContent, "Cancel")
      button!.dispatchEvent(new window.Event("click", { bubbles: true }))
    }),
    enter: async (keys: Parameters<typeof enter>[0]) => {
      let allowed = false
      await act(async () => { allowed = enter(keys) })
      return allowed
    },
    typeText: (value: string) => act(() => {
      const node = input()!
      const prototype = node instanceof window.HTMLInputElement ? window.HTMLInputElement.prototype : window.HTMLTextAreaElement.prototype
      // Browsers expose the default input type as "text"; LinkeDOM returns null without an attribute.
      if (node instanceof window.HTMLInputElement) node.type ||= "text"
      Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(node, value)
      node.dispatchEvent(new window.Event("input", { bubbles: true }))
    }),
    submit: (source: "Save" | "Enter") => act(async () => {
      if (source === "Enter") {
        enter()
        return
      }
      const form = authorView.querySelector("form")!
      const button = form.querySelector("button")!
      assert.equal(button.textContent, "Save")
      const trigger = new window.Event("click", { bubbles: true, cancelable: true })
      // LinkeDOM does not implement native form submission for button clicks.
      if (button.dispatchEvent(trigger)) {
        const submit = new window.Event("submit", { bubbles: true, cancelable: true })
        Object.defineProperty(submit, "submitter", { value: button })
        form.dispatchEvent(submit)
      }
    }),
  }
}
