import { ChannelType } from "@/generated/prisma/enums"
import { attachmentMediaType, safeAttachmentUrl } from "@/lib/attachment"
import { z } from "zod"

const attachmentUrl = z.string().refine(value => safeAttachmentUrl(value) !== null, "A valid file URL is required")
const fileMime = z.string().transform(attachmentMediaType).pipe(
  z.string().max(255, "Invalid file type").regex(/^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/, "Invalid file type"),
)
const channelNameMaxBytes = 256
const utf8 = new TextEncoder()

export const serverFormSchema = z.object({
  name: z.string().trim().min(1, "Server name is required"),
  imageUrl: z.string().min(1, "Server image is required").pipe(attachmentUrl),
})

export const channelFormSchema = z.object({
  name: z.string().trim().min(1, "Channel name is required")
    .refine(name => utf8.encode(name).length <= channelNameMaxBytes, `Channel name must be at most ${channelNameMaxBytes} UTF-8 bytes`)
    .refine(name => name.toLowerCase() !== "general", "Channel name 'general' is reserved"),
  type: z.enum(ChannelType),
})

export const contentFormSchema = z.object({
  content: z.string().refine(content => content.trim().length > 0, "Message cannot be blank"),
})

export const messageFileFormSchema = z.object({
  fileUrl: z.string().min(1, "Upload a file first").pipe(attachmentUrl),
  fileName: z.string().optional(),
  fileMime: fileMime.optional(),
})

export const sendMessageSchema = contentFormSchema.extend({
  fileUrl: attachmentUrl.nullish(),
  fileMime: fileMime.optional(),
  clientMessageId: z.uuid().optional(),
}).refine(values => !values.fileMime || !!values.fileUrl, { path: ["fileMime"], message: "File URL is required" })

export type MessageFileFormData = z.infer<typeof messageFileFormSchema>
export type ServerFormData = z.infer<typeof serverFormSchema>
export type ChannelFormData = z.infer<typeof channelFormSchema>
export type ContentFormData = z.infer<typeof contentFormSchema>
