import Image from "next/image"
import { FileIcon } from "lucide-react"
import { describeAttachment } from "@/lib/attachment"

type AttachmentProps = {
  value: string
  filename?: string
  mime?: string | null
  onViewImage?: (url: string, name: string) => void
}

export function Attachment({ value, filename, mime, onViewImage }: AttachmentProps) {
  const { url, name, kind } = describeAttachment(value, filename, mime)
  if (!url) return <p className="text-sm text-muted-foreground">Attachment unavailable</p>

  const open = (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open attachment: ${name}`}
      className="inline-flex min-h-9 shrink-0 items-center rounded px-2 text-sm font-medium underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      Open
    </a>
  )

  if (kind === "Image") {
    const preview = <Image fill alt={name} src={url} sizes="192px" className="object-contain" unoptimized />
    return (
      <div className="mt-2 flex max-w-full flex-wrap items-end gap-2">
        {onViewImage ? (
          <button
            type="button"
            aria-label={`Preview attachment: ${name}`}
            onClick={() => onViewImage(url, name)}
            className="relative aspect-square w-36 max-w-full overflow-hidden rounded-md border bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            {preview}
          </button>
        ) : (
          <div className="relative aspect-square w-20 max-w-full overflow-hidden rounded-md border bg-secondary">
            {preview}
          </div>
        )}
        {open}
      </div>
    )
  }

  return (
    <div className="mt-2 flex w-full min-w-0 max-w-sm items-center gap-2 rounded-lg border bg-secondary/60 p-2 text-foreground">
      <FileIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere text-sm font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{kind}</p>
      </div>
      {open}
    </div>
  )
}
