"use client";
import type { Member } from "@/generated/prisma/client";
import ChatWelcome from "./chat-welcome";
import { useChatQuery } from "@/hooks/use-chat-query";
import { ArrowDown, Loader2, ServerCrash } from "lucide-react";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cacheChatMessage } from "@/lib/chat-history";
import ChatItem from "./chat-item";
import { format } from "date-fns";
import { useChatSocket } from "@/hooks/use-chat-socket";
import { Button } from "@/components/ui/button";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
interface ChatMessagesProps {
  name: string;
  member: Pick<Member, "id" | "role">;
  readOnly?: boolean;
  chatId: string;
  apiUrl: string;
  socketUrl: string;
  socketQuery: Record<string, string>;
  paramKey: "channelId" | "conversationId";
  paramValue: string;
  type: "channel" | "conversation";
}
const DATE_FORMAT = "d MMM yyyy, HH:mm";

const ChatMessages = ({
  name,
  member,
  readOnly = false,
  chatId,
  apiUrl,
  socketUrl,
  socketQuery,
  paramKey,
  paramValue,
  type,
}: ChatMessagesProps) => {
  const client = useQueryClient();
  const queryKey = `chat:${chatId}`;
  // Phải khớp với key server emit: `chat:${channelId/conversationId}:messages`
  const addKey = `chat:${chatId}:messages`;
  const updateKey = `chat:${chatId}:messages:update`;
  const viewportRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isFetchingNextPage,
    status,
    messages,
    refetch,
  } = useChatQuery({
    queryKey,
    apiUrl,
    paramKey,
    paramValue,
  });
  useChatSocket({ queryKey, addKey, updateKey });

  useEffect(() => {
    const viewport = viewportRef.current;
    const history = historyRef.current;
    if (!viewport || !history || !hasNextPage || isFetching || isFetchNextPageError) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !viewport.hasAttribute("data-pending-scroll")) {
        void fetchNextPage({ cancelRefetch: false });
      }
    }, { root: viewport, rootMargin: "120px 0px 0px 0px" });

    observer.observe(history);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetching, isFetchNextPageError]);

  if (status === "pending") {
    return (
      <div className="flex flex-col flex-1 justify-center items-center">
        <Loader2 className="h-7 w-7 text-stone-500 animate-spin my-4" />
        <p className="text-xs text-stone-500 dark:text-stone-400">
          Loading messages...
        </p>
      </div>
    );
  }
  if (status === "error" && !data) {
    return (
      <div className="flex flex-col flex-1 justify-center items-center">
        <ServerCrash className="h-7 w-7 text-stone-500 my-4" />
        <p className="text-xs text-stone-500 dark:text-stone-400">
          Could not load messages.
        </p>
        <Button type="button" variant="ghost" size="sm" disabled={isFetching} onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end" scrollEdgeThreshold={100}>
      <MessageScroller className="flex-1">
        <MessageScrollerViewport ref={viewportRef}>
          {/* Keep the loading row outside the transcript so its first message can anchor prepended history. */}
          {hasNextPage && (
            <div ref={historyRef} className="mt-4 flex min-h-12 items-center justify-center [overflow-anchor:none]">
              {isFetchingNextPage ? (
                <Loader2 className="h-5 w-5 text-stone-500 animate-spin" />
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isFetching}
                  onClick={() => fetchNextPage({ cancelRefetch: false })}
                >
                  {isFetchNextPageError ? "Retry loading previous messages" : "Load previous messages"}
                </Button>
              )}
            </div>
          )}
          <MessageScrollerContent className="justify-end gap-0 py-4">
            {!hasNextPage && (
              <MessageScrollerItem>
                <ChatWelcome type={type} name={name} />
              </MessageScrollerItem>
            )}
            {messages.map((message) => (
              <MessageScrollerItem key={message.id} messageId={message.id}>
                <ChatItem
                  type={type}
                  id={message.id}
                  currentMember={member}
                  readOnly={readOnly}
                  member={message.member}
                  content={message.content}
                  fileUrl={message.fileUrl}
                  fileMime={message.fileMime}
                  deleted={message.deleted}
                  timestamps={format(new Date(message.createdAt), DATE_FORMAT)}
                  isUpdated={message.updatedAt !== message.createdAt}
                  updatedAt={message.updatedAt}
                  onEditSaved={updated => cacheChatMessage(client, queryKey, updated, false)}
                  socketUrl={socketUrl}
                  socketQuery={socketQuery}
                />
              </MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton
          size="sm"
          variant="outline"
          onClick={() => viewportRef.current?.focus({ preventScroll: true })}
        >
          <ArrowDown data-icon="inline-start" aria-hidden="true" />
          Jump to latest
        </MessageScrollerButton>
      </MessageScroller>
    </MessageScrollerProvider>
  );
};

export default ChatMessages;
