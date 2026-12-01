"use client"

import { useCallback, useRef, useState, type ReactNode } from "react"
import { LiveKitRoom } from "@livekit/components-react"
import "@livekit/components-styles"
import { useRoomToken } from "@/hooks/use-room-token"
import type { ChatScope } from "@/lib/chat-access"

interface RoomProps {
  kind: ChatScope["kind"]
  id: string
  audio: boolean
  video: boolean
  theme?: string
  children: ReactNode
}

function RoomAttempt({ kind, id, audio, video, theme, children, retry }: RoomProps & { retry(): void }) {
  const result = useRoomToken(kind, id)
  const [connected, setConnected] = useState(false)
  const [failure, setFailure] = useState("")
  const [deviceWarning, setDeviceWarning] = useState("")
  const joined = useRef(false)
  const onConnected = useCallback(() => {
    joined.current = true
    setConnected(true)
  }, [])
  const onDisconnected = useCallback(() => {
    const message = joined.current ? "Disconnected" : "Unable to connect to the room."
    setFailure(previous => previous || message)
  }, [])
  const onDeviceFailure = useCallback(() => {
    const message = "Check microphone, camera, or screen-sharing permissions and try again."
    if (joined.current) setDeviceWarning(message)
    else setFailure(message)
  }, [])
  const onError = useCallback((error: Error) => {
    if (joined.current || error.name === "NotAllowedError") onDeviceFailure()
    else setFailure(previous => previous || "Unable to connect to the room.")
  }, [onDeviceFailure])

  const error = result && "error" in result ? result.error : failure
  if (error) return (
    <div className="flex h-full flex-col items-center justify-center gap-3">
      <p role="alert">{error}</p>
      <button onClick={retry} className="text-primary underline">Retry</button>
    </div>
  )
  if (!result || !("token" in result)) return <RoomStatus>Requesting room token…</RoomStatus>

  return (
    <LiveKitRoom serverUrl={process.env.NEXT_PUBLIC_LIVEKIT_URL} token={result.token}
      connect audio={audio} video={video} options={{ adaptiveStream: true, dynacast: true }}
      onError={onError} onConnected={onConnected} onDisconnected={onDisconnected}
      onMediaDeviceFailure={onDeviceFailure} data-lk-theme={theme} className="flex h-full flex-col">
      {deviceWarning && (
        <div role="status" className="flex shrink-0 items-center justify-between gap-3 p-2">
          {deviceWarning}
          <button type="button" onClick={() => setDeviceWarning("")} className="underline">Dismiss</button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        {connected ? children : <RoomStatus>Connecting to room…</RoomStatus>}
      </div>
    </LiveKitRoom>
  )
}

function RoomStatus({ children }: { children: ReactNode }) {
  return <div role="status" className="flex h-full items-center justify-center text-muted-foreground">{children}</div>
}

export function RoomSession(props: RoomProps) {
  const [attempt, setAttempt] = useState(0)
  return <RoomAttempt key={`${props.kind}:${props.id}:${attempt}`} {...props} retry={() => setAttempt(n => n + 1)} />
}
