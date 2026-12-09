"use client";

import { useState } from "react"
import { UploadDropzone } from "@/lib/uploadthing"
import { X } from "lucide-react"
import { Attachment } from "./attachment"

type FileUploadProps = {
  onChange: (url: string, fileName?: string, fileMime?: string) => void
  value: string
  endpoint: "messageFile" | "serverImage"
  fileName?: string
  fileMime?: string
  disabled?: boolean
}

const FileUpload = ({ onChange, value, endpoint, fileName, fileMime, disabled }: FileUploadProps) => {
  const [error, setError] = useState<string | null>(null)

  if (value) {
    return (
      <div className="flex min-w-0 max-w-full items-start gap-2">
        <Attachment value={value} filename={fileName} mime={endpoint === "serverImage" ? "image/*" : fileMime} />
        <button
          type="button"
          aria-label="Remove attachment"
          disabled={disabled}
          onClick={() => onChange("")}
          className="mt-2 grid size-9 shrink-0 place-items-center rounded border focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="min-w-0">
      <UploadDropzone
        endpoint={endpoint}
        disabled={disabled}
        onUploadBegin={() => setError(null)}
        onClientUploadComplete={(files) => {
          const [file] = files
          if (file) onChange(file.ufsUrl || file.url, file.name, file.type || undefined)
        }}
        onUploadError={() => setError("Could not upload the file. Try again.")}
      />
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}

export default FileUpload
