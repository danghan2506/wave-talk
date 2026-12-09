"use client"
import { ContentFormData, contentFormSchema } from "@/validation/form-schema"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { cacheChatMessage } from "@/lib/chat-history"
import type { PublicChatMessage } from "@/lib/chat-message"
import { Button } from "@/components/ui/button"
import axios from "axios"
import { v4 as randomUUID } from "uuid"
import qs from "query-string"
import { Form, FormControl, FormField, FormItem, FormMessage } from "../ui/form"
import { Plus } from "lucide-react"
import { Input } from "../ui/input"
import { useModal } from "@/hooks/use-modal-store"
import {EmojiPicker} from "@/components/emoji-picker"
interface ChatInputProps {
    apiUrl: string
    query: Record<string, string>
    name: string
    type: "conversation" | "channel"
}
type SendOperation = { content: string, clientMessageId: string }
type FailedMessage = SendOperation & { retrying: boolean }

const ChatInput = ({apiUrl, query, name, type} : ChatInputProps) => {
  const client = useQueryClient()
  const queryKey = `chat:${type === "channel" ? query.channelId : query.conversationId}`
  const [failedMessages, setFailedMessages] = useState<FailedMessage[]>([])
  const {onOpen} = useModal()
  const contentForm = useForm<ContentFormData>({
    resolver :zodResolver(contentFormSchema),
    defaultValues: {
        content: "",
    }
  })
  const send = async (operation: SendOperation) => {
    try {
      const url = qs.stringifyUrl({ url: apiUrl, query })
      const { data } = await axios.post<PublicChatMessage>(url, operation)
      cacheChatMessage(client, queryKey, data, true)
      setFailedMessages(messages => messages.filter(message => message.clientMessageId !== operation.clientMessageId))
    } catch {
      setFailedMessages(messages => [
        ...messages.filter(message => message.clientMessageId !== operation.clientMessageId),
        { ...operation, retrying: false },
      ])
    }
  }
  const onSubmit = ({ content }: ContentFormData) => {
    const operation = { content, clientMessageId: randomUUID() }
    contentForm.reset({ content: "" })
    void send(operation)
  }
  const retry = ({ content, clientMessageId }: FailedMessage) => {
    setFailedMessages(messages => messages.map(message =>
      message.clientMessageId === clientMessageId ? { ...message, retrying: true } : message,
    ))
    void send({ content, clientMessageId })
  }
    return (
       <Form {...contentForm}>
      <form onSubmit={contentForm.handleSubmit(onSubmit)} className="px-4 py-4">
        {failedMessages.map(message => (
          <div key={message.clientMessageId} className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-md border px-3 py-2">
            <div className="min-w-0 text-sm">
              <p role="status" className="text-destructive">{message.retrying ? "Retrying send…" : "Could not send message."}</p>
              <p className="break-words whitespace-pre-wrap">{message.content}</p>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={message.retrying} onClick={() => retry(message)}>
              Retry
            </Button>
          </div>
        ))}
        <FormField
          control={contentForm.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <div className="relative p-4 pb-6">
                  <button
                    type="button"
                    onClick={() => onOpen("messageFile", {apiUrl, query})}
                    className="absolute top-7 left-8 h-[24px] w-[24px] bg-stone-500 dark:bg-stone-400 hover:bg-stone-600 dark:hover:bg-stone-300 transition rounded-full p-1 flex items-center justify-center"
                  >
                    <Plus className="text-white dark:text-[#313338] h-4 w-4" />
                  </button>
        
                  {/* Input field */}
                  <Input
                    className="px-14 py-6 bg-stone-200/90 dark:bg-zinc-700/75 border-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 text-stone-600 dark:text-zinc-200"
                    placeholder={`Message ${
                      type === "conversation" ? name : "#" +`${name}`
                    }`}
                    {...field} // Đặt tất cả props từ useForm
                  />
                  <div className="absolute top-7 right-8">
                    <EmojiPicker onChange={(emoji: string) => field.onChange(`${field.value} ${emoji}`)}/>
                  </div>
                </div>
              </FormControl>
              {/* Hiển thị lỗi validation (nếu có) */}
              <FormMessage className="pl-14" />
            </FormItem>
          )}
        />
      </form>
    </Form>
  )
}

export default ChatInput
