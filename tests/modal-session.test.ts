import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { act, createElement } from "react"
import { parseHTML } from "linkedom"

const modules = createRequire(__filename)

test("session switch closes the modal and isolates late completions from the prior identity", async t => {
  let identity = { userId: "first", sessionId: "one" }
  modules.cache[modules.resolve("@clerk/nextjs")] = {
    exports: { useAuth: () => identity }, loaded: true,
  } as NodeJS.Module
  const { SocketProvider } = modules("../src/components/provider/socket-provider")
  const { useModal } = modules("../src/hooks/use-modal-store") as typeof import("../src/hooks/use-modal-store")
  const { window, document } = parseHTML("<main></main>")
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }))
  const previous = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = "http://fixture.invalid"
  const root = modules("react-dom/client").createRoot(document.querySelector("main"))
  t.after(async () => {
    await act(() => root.unmount())
    for (const key of ["window", "document", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, key)
    if (previous) process.env.NEXT_PUBLIC_SITE_URL = previous
    else delete process.env.NEXT_PUBLIC_SITE_URL
  })
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  function ModalUser() {
    const { type, data, onOpen } = useModal()
    return createElement("button", {
      onClick: () => {
        onOpen("members", { imageName: "old-private-roster" })
        void pending.then(() => onOpen("members", { imageName: "late-private-roster" }))
      },
    }, type ? data.imageName : "closed")
  }
  const render = () => act(() => root.render(createElement(SocketProvider, {}, createElement(ModalUser))))
  const button = () => document.querySelector("button")!
  await render()
  await act(() => button().dispatchEvent(new window.Event("click", { bubbles: true })))
  assert.equal(button().textContent, "old-private-roster")
  identity = { userId: "second", sessionId: "two" }
  await render()
  const afterSwitch = button().textContent
  await act(async () => { finish(); await pending })
  assert.deepEqual([afterSwitch, button().textContent], ["closed", "closed"])
})
