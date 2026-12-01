"use client"

import { VideoConference } from "@livekit/components-react"
import { useTheme } from "next-themes"
import { RoomSession } from "./room-session"

interface MediaRoomProps {
  chatId: string
  video: boolean
  audio: boolean
}

export default function MediaRoom({ chatId, video, audio }: MediaRoomProps) {
  const { resolvedTheme } = useTheme()
  return (
    <RoomSession kind="conversation" id={chatId} video={video} audio={audio} theme={resolvedTheme === "dark" ? "dark" : "light"}>
      <VideoConference />
    </RoomSession>
  )
}
