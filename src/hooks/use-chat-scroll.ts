import { useEffect, useLayoutEffect, useRef, type RefObject, type UIEvent } from "react";

type ChatScrollProps = {
  chatRef: RefObject<HTMLDivElement | null>;
  historyRef: RefObject<HTMLDivElement | null>;
  shouldLoadMore: boolean;
  loadMore: (options: { cancelRefetch: boolean }) => void;
  latestMessageId?: string;
};

export const useChatScroll = ({
  chatRef,
  historyRef,
  shouldLoadMore,
  loadMore,
  latestMessageId,
}: ChatScrollProps) => {
  const isNearBottom = useRef(true);

  useEffect(() => {
    const chat = chatRef.current;
    const history = historyRef.current;
    if (!chat || !history || !shouldLoadMore) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        loadMore({ cancelRefetch: false });
      }
    }, { root: chat, rootMargin: "120px 0px 0px 0px" });

    observer.observe(history);
    return () => observer.disconnect();
  }, [chatRef, historyRef, shouldLoadMore, loadMore]);

  useLayoutEffect(() => {
    const chat = chatRef.current;
    if (chat && isNearBottom.current) {
      chat.scrollTop = 0;
    }
  }, [chatRef, latestMessageId]);

  return (event: UIEvent<HTMLDivElement>) => {
    // In the reversed list, zero is the newest end of the chat.
    isNearBottom.current = event.currentTarget.scrollTop >= -100;
  };
};
