"use client"

import { useEffect, useState } from "react"
import type { ChatScope } from "@/lib/chat-access"

type TokenResult = { token: string } | { error: string }

export function useRoomToken(kind: ChatScope["kind"], id: string) {
  const [result, setResult] = useState<TokenResult | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function requestToken() {
      try {
        const params = new URLSearchParams({ kind, room: id })
        const response = await fetch(`/api/token?${params}`, {
          signal: controller.signal, cache: "no-store",
        })
        if (!response.ok) throw Error("Room access unavailable")
        const data = await response.json()
        if (typeof data?.token !== "string" || !data.token.trim()) throw Error("Missing token")
        if (!controller.signal.aborted) setResult({ token: data.token })
      } catch {
        if (!controller.signal.aborted) setResult({ error: "Unable to get access to this room." })
      }
    }
    void requestToken()
    return () => controller.abort()
  }, [kind, id])

  return result
}
