import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"
import { act, createElement, useEffect, type ReactNode } from "react"
import { ModalStoreProvider, useModal } from "../src/hooks/use-modal-store"
import { renderToStaticMarkup as renderMarkup } from "react-dom/server"
import { parseHTML } from "linkedom"
import { channelFormSchema, contentFormSchema, sendMessageSchema, serverFormSchema } from "../src/validation/form-schema"

const renderToStaticMarkup = (element: ReactNode) => renderMarkup(createElement(ModalStoreProvider, {}, element))
const modules = createRequire(__filename)
function fixture(path: string, exports: object) {
  modules.cache[modules.resolve(path)] = { exports, loaded: true } as NodeJS.Module
}

fixture("next/navigation", { useParams: () => ({ serverId: "server" }), useRouter: () => ({ push() {} }) })
fixture("../src/components/action-tooltip", { __esModule: true, default: ({ children }: { children: ReactNode }) => children })
fixture("../src/lib/uploadthing", { UploadDropzone: () => null })

const author = { id: "author", role: "ADMIN" as const, profile: { name: "Author", imageUrl: "/author.png" } }
const url = "https://example.ufs.sh/f/opaque"
const item = (name: string, fileUrl: string | null, fileMime?: string) => {
  const ChatItem = modules("../src/components/chat/chat-item").default
  return renderToStaticMarkup(createElement(ChatItem, {
    type: "channel", id: "message", content: name, member: author, currentMember: author,
    timestamps: "12:00", deleted: false, isUpdated: false, updatedAt: "2026-01-01",
    socketUrl: "/api/socket/messages", socketQuery: {},
    fileUrl, fileMime,
  }))
}

for (const [name, mime, label, fileUrl = url] of [
  ["picture", "image/png", "Image"],
  ["document.pdf", "application/pdf", "PDF"],
  ["song.mp3", "audio/mpeg", "Audio"],
  ["clip.mp4", "video/mp4", "Video"],
  ["archive.zip", "application/zip", "File"],
  ["legacy.mp3", "application/octet-stream", "Audio"],
  ["opaque", undefined, "PDF", "https://example.ufs.sh/f/guide.pdf?download=1"],
  ["old.PNG", undefined, "Image"],
  ["old.pdf", undefined, "PDF"],
  ["opaque", undefined, "File"],
  ["looks-like.png", "application/x-unknown", "File"],
] as const) {
  test(`attachment preview and chat render ${name} as ${label}`, () => {
    const FileUpload = modules("../src/components/file-upload").default
    const preview = renderToStaticMarkup(createElement(FileUpload, {
      endpoint: "messageFile", value: fileUrl, fileName: name, fileMime: mime, onChange() {},
    }))
    const chat = item(name, fileUrl, mime)
    for (const [markup, opensImageViewer] of [[preview, false], [chat, true]] as const) {
      const { document } = parseHTML(markup)
      assert.equal(!!document.querySelector("img"), label === "Image")
      if (label === "Image") {
        const image = document.querySelector("img")!
        assert.equal(image.getAttribute("src"), fileUrl)
        assert.equal(image.getAttribute("alt"), name)
        assert.equal(!!image.closest('button[aria-label^="Preview attachment"]'), opensImageViewer)
        continue
      }
      const link = document.querySelector('a[aria-label^="Open attachment"]')
      assert.equal(link?.getAttribute("href"), fileUrl)
      assert.equal(link?.getAttribute("target"), "_blank")
      assert.ok(link?.getAttribute("rel")?.includes("noopener"))
      assert.ok(markup.includes(label))
    }
  })
}

test("chat wraps long filenames at narrow widths and preserves text newlines", () => {
  const name = "x".repeat(330) + ".zip"
  assert.match(item(name, url), /wrap-anywhere/)
  assert.ok(item(name, url).includes(name))
  assert.match(item("first\nsecond", null), /whitespace-pre-wrap/)
  assert.match(item("first\nsecond", null), /first\nsecond/)
})

test("unsafe attachment URLs do not render a navigation or image", () => {
  const markup = item("picture.png", "javascript:alert(1)", "image/png")
  assert.doesNotMatch(markup, /javascript:|<img|<a /)
  assert.match(markup, /Attachment unavailable/)
  assert.equal(sendMessageSchema.safeParse({ content: "file", fileUrl: "data:text/html,text" }).success, false)
})

test("input rules reject blank trimmed names and messages and preserve text spacing", () => {
  assert.equal(serverFormSchema.safeParse({ name: " \t ", imageUrl: url }).success, false)
  assert.equal(channelFormSchema.safeParse({ name: "   ", type: "TEXT" }).success, false)
  assert.equal(channelFormSchema.safeParse({ name: " gEnErAl ", type: "TEXT" }).success, false)
  assert.equal(channelFormSchema.safeParse({ name: "news", type: "invalid" }).success, false)
  assert.equal(channelFormSchema.parse({ name: " News ", type: "TEXT" }).name, "News")
  assert.equal(contentFormSchema.safeParse({ content: " \n\t " }).success, false)
  assert.equal(sendMessageSchema.safeParse({ content: " \n\t " }).success, false)
  assert.equal(contentFormSchema.parse({ content: "  hi\nthere  " }).content, "  hi\nthere  ")
})

test("channel names use at most 256 UTF-8 bytes after trimming", () => {
  const name = "🎵".repeat(64)
  assert.equal(channelFormSchema.parse({ name: ` ${name} `, type: "AUDIO" }).name, name)
  const tooLong = channelFormSchema.safeParse({ name: name + "a", type: "AUDIO" })
  assert.equal(tooLong.success, false)
  if (!tooLong.success) assert.deepEqual(tooLong.error.issues[0].path, ["name"])
})

test("chat message and channel actions have named menu buttons", () => {
  const { document } = parseHTML(item("hello", null))
  assert.ok(document.querySelector('button[aria-label="Message options"][aria-haspopup="menu"]'))
  assert.equal(document.querySelector("button button"), null)
  const ServerChannel = modules("../src/components/server-channel").default
  const channel = parseHTML(renderToStaticMarkup(createElement(ServerChannel, {
    channel: { id: "channel", name: "news", type: "TEXT" }, server: { id: "server" }, role: "ADMIN",
  }))).document
  assert.ok(channel.querySelector('button[aria-label="Channel options"][aria-haspopup="menu"]'))
  assert.equal(channel.querySelector("button button"), null)
})


test("attachment modal reports failed upload/send and reuses its operation ID until the POST receipt is cached", async t => {
  const axios = modules("axios")
  const { window } = parseHTML("<html><body><main></main></body></html>")
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = modules("react-dom/client") as typeof import("react-dom/client")
  const { QueryClient, QueryClientProvider } = modules("@tanstack/react-query") as typeof import("@tanstack/react-query")
  const { chatReceiptKey } = modules("../src/lib/chat-history") as typeof import("../src/lib/chat-history")
  const Wrapper = ({ children }: { children: ReactNode }) => createElement("div", {}, children)
  fixture("../src/components/ui/dialog", {
    Dialog: ({ open, children }: { open: boolean, children: ReactNode }) => open ? children : null,
    DialogDescription: Wrapper, DialogHeader: Wrapper, DialogContent: Wrapper, DialogTitle: Wrapper, DialogFooter: Wrapper,
  })
  const dropzone = modules("../src/lib/uploadthing")
  t.mock.method(dropzone, "UploadDropzone", (props: {
    onUploadError: (error: Error) => void,
    onClientUploadComplete: (files: { ufsUrl: string, name: string, type: string }[]) => void,
  }) => createElement("div", {},
    createElement("button", { type: "button", id: "fail-upload", onClick: () => props.onUploadError(Error("offline")) }, "fail"),
    createElement("button", { type: "button", id: "invalid-upload", onClick: () => props.onClientUploadComplete([
      { ufsUrl: url, name: "archive", type: "not-a-media-type" },
    ]) }, "invalid"),
    createElement("button", { type: "button", id: "upload", onClick: () => props.onClientUploadComplete([
      { ufsUrl: url, name: "recording", type: "Audio/Ogg; codecs=opus" },
    ]) }, "upload"),
  ))
  const MessageFileModal = modules("../src/components/modals/message-file-modal").default
  const client = new QueryClient()
  const receipt = {
    id: "receipt", content: "recording", fileUrl: url, fileMime: "audio/ogg",
    deleted: false, createdAt: "2026-01-01", updatedAt: "2026-01-01", member: author,
  }
  const requests: { clientMessageId?: string, fileMime?: string }[] = []
  t.mock.method(axios, "post", async (_url: string, data: (typeof requests)[number]) => {
    requests.push(data)
    if (requests.length === 1) throw Error("response lost")
    return { data: receipt }
  })
  const element = window.document.querySelector("main")!
  const root = createRoot(element)
  t.after(async () => {
    await act(() => root.unmount())
    client.clear()
    Reflect.deleteProperty(globalThis, "window")
    Reflect.deleteProperty(globalThis, "document")
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT")
  })
  const fire = (selector: string, event: string) => act(async () => {
    element.querySelector(selector)!.dispatchEvent(new window.Event(event, { bubbles: true, cancelable: true }))
  })
  function OpenAttachment() {
    const { onOpen } = useModal()
    useEffect(() => { onOpen("messageFile", { apiUrl: "/api/socket/messages", query: { channelId: "room" } }) }, [onOpen])
    return createElement(MessageFileModal)
  }
  await act(() => root.render(createElement(ModalStoreProvider, {},
    createElement(QueryClientProvider, { client }, createElement(OpenAttachment)))))
  await fire("#fail-upload", "click")
  assert.match(element.querySelector('[role="alert"]')?.textContent ?? "", /could not upload/i)
  await fire("#invalid-upload", "click")
  await fire("form", "submit")
  const invalidMimeAlert = element.querySelector('[role="alert"]')?.textContent ?? ""
  assert.equal(requests.length, 0)
  await fire('[aria-label="Remove attachment"]', "click")
  await fire("#upload", "click")
  await fire("form", "submit")
  assert.equal(requests.length, 1, "an upload with MIME parameters reaches the API")
  assert.match(invalidMimeAlert, /invalid file type/i)
  assert.match(element.querySelector('[role="alert"]')?.textContent ?? "", /could not send/i)
  await fire("form", "submit")
  assert.equal(requests.length, 2)
  assert.match(requests[0].clientMessageId ?? "", /^[a-f0-9-]{36}$/)
  assert.deepEqual(requests[1], requests[0])
  assert.equal(requests[0].fileMime, "audio/ogg")
  assert.deepEqual(client.getQueryData(chatReceiptKey("chat:room")), [{ message: receipt, created: true }])
  assert.equal(element.querySelector("form"), null)
})
