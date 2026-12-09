export function safeAttachmentUrl(value: string) {
  if (value.includes("\\") || Array.from(value).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return null
  if (value.startsWith("/") && !value.startsWith("//")) return value
  try {
    const url = new URL(value)
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) return url.href
  } catch {
    return null
  }
  return null
}

const extensions = {
  Image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "ico", "apng"],
  PDF: ["pdf"],
  Audio: ["mp3", "wav", "ogg", "flac", "aac", "m4a", "opus"],
  Video: ["mp4", "webm", "mov", "m4v", "mkv", "avi"],
} as const

export function attachmentMediaType(value: string) {
  return value.split(";", 1)[0].trim().toLowerCase()
}

export function describeAttachment(value: string, filename?: string, mime?: string | null) {
  const url = safeAttachmentUrl(value)
  const path = url ? new URL(url, "https://attachment.invalid").pathname : ""
  const extension = (input?: string) => input?.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase()
  const ext = extension(filename) ?? extension(path)
  const type = mime == null ? undefined : attachmentMediaType(mime)
  let kind = "File"
  if (type === "application/pdf") kind = "PDF"
  else if (type?.startsWith("image/")) kind = "Image"
  else if (type?.startsWith("audio/")) kind = "Audio"
  else if (type?.startsWith("video/")) kind = "Video"
  else if (!type || type === "application/octet-stream") {
    kind = Object.entries(extensions).find(([, values]) => values.some(value => value === ext))?.[0] ?? "File"
  }
  const name = filename && filename !== value ? filename : path.split("/").pop() || "Attachment"
  return { url, name, kind }
}
