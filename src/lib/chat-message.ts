import type { MemberRole } from "@/generated/prisma/enums"

export const chatMessageSelect = {
  id: true, content: true, fileUrl: true, deleted: true, createdAt: true, updatedAt: true,
  member: { select: { id: true, role: true, profile: { select: { name: true, imageUrl: true } } } },
} as const

type MessageRow = {
  id: string
  content: string
  fileUrl: string | null
  deleted: boolean
  createdAt: Date | string
  updatedAt: Date | string
  member: { id: string, role: MemberRole, profile: { name: string, imageUrl: string } }
}

export function publicChatMessage(row: MessageRow) {
  const { id, content, fileUrl, deleted, member } = row
  return {
    id, content, fileUrl, deleted,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
    member: { id: member.id, role: member.role, profile: { name: member.profile.name, imageUrl: member.profile.imageUrl } },
  }
}

export type PublicChatMessage = ReturnType<typeof publicChatMessage>

export function messagePermissions(kind: "channel" | "conversation", viewer: { id: string, role: MemberRole }, authorId: string) {
  const owner = viewer.id === authorId
  return { edit: owner, remove: owner || (kind === "channel" && (viewer.role === "ADMIN" || viewer.role === "MODERATOR")) }
}
