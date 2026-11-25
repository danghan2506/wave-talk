"use client";
import { Member, Profile, Message } from "@/generated/prisma/client";
import ChatWelcome from "./chat-welcome";
import { useChatQuery } from "@/hooks/use-chat-query";
import { Loader2, ServerCrash } from "lucide-react";
import { Fragment, useRef } from "react";
import ChatItem from "./chat-item";
import { format } from "date-fns";
import { useChatSocket } from "@/hooks/use-chat-socket";
import { useChatScroll } from "@/hooks/use-chat-scroll";
interface ChatMessagesProps {
  name: string;
  member: Member;
  chatId: string;
  apiUrl: string;
  socketUrl: string;
  socketQuery: Record<string, string>;
  paramKey: "channelId" | "conversationId";
  paramValue: string;
  type: "channel" | "conversation";
}
const DATE_FORMAT = "d MMM yyyy, HH:mm";
type MessageWithMemberWithProfile = Message & {
  member: Member & {
    profile: Profile;
  };
};

const ChatMessages = ({
  name,
  member,
  chatId,
  apiUrl,
  socketUrl,
  socketQuery,
  paramKey,
  paramValue,
  type,
}: ChatMessagesProps) => {
  const queryKey = `chat:${chatId}`;
  // Phải khớp với key server emit: `chat:${channelId/conversationId}:messages`
  const addKey = `chat:${chatId}:messages`;
  const updateKey = `chat:${chatId}:messages:update`;
  const chatRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isFetchingNextPage,
    status,
  } = useChatQuery({
    queryKey,
    apiUrl,
    paramKey,
    paramValue,
  });
  useChatSocket({ queryKey, addKey, updateKey });
  const handleScroll = useChatScroll({
    chatRef,
    historyRef,
    loadMore: fetchNextPage,
    shouldLoadMore: hasNextPage && !isFetching && !isFetchNextPageError,
    latestMessageId: data?.pages[0]?.items[0]?.id,
  });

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
          Something went wrong.
        </p>
      </div>
    );
  }
  return (
    <div ref={chatRef} onScroll={handleScroll} className="flex-1 min-h-0 flex flex-col-reverse py-4 overflow-y-auto">
      <div className="flex shrink-0 flex-col-reverse">
        {data?.pages?.map((group, i) => (
          <Fragment key={i}>
            {group.items.map((message: MessageWithMemberWithProfile) => (
              <ChatItem
                key={message.id}
                id={message.id}
                currentMember={member}
                member={message.member}
                content={message.content}
                fileUrl={message.fileUrl}
                deleted={message.deleted}
                timestamps={format(new Date(message.createdAt), DATE_FORMAT)}
                isUpdated={message.updatedAt !== message.createdAt}
                socketUrl={socketUrl}
                socketQuery={socketQuery}
              />
            ))}
          </Fragment>
        ))}
      </div>
      {hasNextPage ? (
        <div ref={historyRef} className="flex min-h-12 shrink-0 items-center justify-center [overflow-anchor:none]">
          {isFetchingNextPage ? (
            <Loader2 className="h-5 w-5 text-stone-500 animate-spin" />
          ) : (
            <button
              type="button"
              disabled={isFetching}
              onClick={() => fetchNextPage({ cancelRefetch: false })}
              className="text-zinc-500 hover:text-zinc-600 dark:text-zinc-400 text-xs dark:hover:text-zinc-300 transition"
            >
              Load previous messages
            </button>
          )}
        </div>
      ) : (
        <ChatWelcome type={type} name={name} />
      )}
    </div>
  );
};

export default ChatMessages;
