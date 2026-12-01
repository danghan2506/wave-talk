"use client"

import { useCallback, useState, type ReactNode } from "react"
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
  const onConnected = useCallback(() => setConnected(true), [])
  const onDisconnected = useCallback(() => {
    setFailure(previous => previous || (connected ? "Disconnected" : "Unable to connect to the room."))
  }, [connected])
  const onDeviceFailure = useCallback(() => setFailure("Check microphone or camera permissions and try again."), [])
  const onError = useCallback((error: Error) => {
    if (error.name === "NotAllowedError") onDeviceFailure()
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
      onMediaDeviceFailure={onDeviceFailure} data-lk-theme={theme} className="h-full">
      {connected ? children : <RoomStatus>Connecting to room…</RoomStatus>}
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
