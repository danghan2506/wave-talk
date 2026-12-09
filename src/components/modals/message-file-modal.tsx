"use client"

import { useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import axios from "axios"
import qs from "query-string"
import { v4 as randomUUID } from "uuid"
import { Dialog, DialogDescription, DialogHeader, DialogContent, DialogTitle, DialogFooter } from "../ui/dialog"
import { Button } from "../ui/button"
import { Form, FormField, FormItem, FormMessage } from "../ui/form"
import FileUpload from "../file-upload"
import { useModal } from "@/hooks/use-modal-store"
import { cacheChatMessage } from "@/lib/chat-history"
import type { PublicChatMessage } from "@/lib/chat-message"
import { type MessageFileFormData, messageFileFormSchema } from "@/validation/form-schema"

const MessageFileModal = () => {
  const { isOpen, onClose, type, data } = useModal()
  const client = useQueryClient()
  const operationId = useRef<string | null>(null)
  const form = useForm<MessageFileFormData>({
    resolver: zodResolver(messageFileFormSchema),
    defaultValues: { fileUrl: "", fileName: "" },
  })
  const isLoading = form.formState.isSubmitting
  const mimeError = form.formState.errors.fileMime?.message
  const close = () => {
    operationId.current = null
    form.reset()
    onClose()
  }

  const onSubmit = async ({ fileUrl, fileName, fileMime }: MessageFileFormData) => {
    const { apiUrl, query } = data
    if (!apiUrl || !query) return
    operationId.current ??= randomUUID()

    try {
      const url = qs.stringifyUrl({ url: apiUrl, query })
      const { data: receipt } = await axios.post<PublicChatMessage>(url, {
        fileUrl,
        fileMime,
        content: fileName?.trim() ? fileName : fileUrl,
        clientMessageId: operationId.current,
      })
      cacheChatMessage(client, `chat:${query.channelId ?? query.conversationId}`, receipt, true)
      close()
    } catch {
      form.setError("root", { message: "Could not send the attachment. Try again." })
    }
  }

  return (
    <Dialog open={isOpen && type === "messageFile"} onOpenChange={open => { if (!open && !isLoading) close() }}>
      <DialogContent returnFocusTo={data.returnFocusTo} className="min-w-0 gap-0 p-0">
        <DialogHeader className="px-6 pt-8">
          <DialogTitle className="text-center text-2xl font-bold">Add an attachment</DialogTitle>
          <DialogDescription className="text-center">Send a file as a message</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="min-w-0">
            <div className="px-6 py-4">
              <FormField control={form.control} name="fileUrl" render={({ field }) => (
                <FormItem className="min-w-0">
                  <FileUpload
                    endpoint="messageFile"
                    value={field.value}
                    fileName={form.watch("fileName")}
                    fileMime={form.watch("fileMime")}
                    disabled={isLoading}
                    onChange={(url, name, mime) => {
                      operationId.current = null
                      form.clearErrors()
                      field.onChange(url)
                      form.setValue("fileName", name)
                      form.setValue("fileMime", mime)
                    }}
                  />
                  <FormMessage role="alert" />
                  {mimeError && <p role="alert" className="text-sm text-destructive">{mimeError}</p>}
                </FormItem>
              )} />
              {form.formState.errors.root?.message && (
                <p role="alert" className="mt-2 text-sm text-destructive">{form.formState.errors.root.message}</p>
              )}
            </div>
            <DialogFooter className="px-6 py-4">
              <Button type="submit" disabled={isLoading}>Send attachment</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

export default MessageFileModal
