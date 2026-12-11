import type { Member } from "@/generated/prisma/client";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import UserAvatar from "../user-avatar";
import ActionTooltip from "../action-tooltip";
import { Edit, MoreHorizontal, ShieldUser, Trash, User, UserStar } from "lucide-react";
import { Attachment } from "../attachment";
import { cn } from "@/lib/utils";
import { ContentFormData, contentFormSchema } from "@/validation/form-schema"
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormMessage } from "../ui/form";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import qs from "query-string"
import axios from "axios";
import { useModal } from "@/hooks/use-modal-store";
import { useParams, useRouter } from "next/navigation";
import { messagePermissions, type PublicChatMessage } from "@/lib/chat-message";

interface ChatItemProps {
  type: "channel" | "conversation";
  id: string;
  content: string;
  member: PublicChatMessage["member"];
  timestamps: string;
  fileUrl: string | null;
  fileMime?: string | null;
  deleted: boolean;
  currentMember: Pick<Member, "id" | "role">;
  readOnly?: boolean;
  isUpdated: boolean;
  updatedAt: PublicChatMessage["updatedAt"];
  socketUrl: string;
  onEditSaved?: (message: PublicChatMessage) => void;
  socketQuery: Record<string, string>;
}
const roleIconMap = {
  GUEST: <User className="h-4 w-4 mr-2 text-emerald-500" />,
  MODERATOR: <UserStar className="h-4 w-4 mr-2 text-emerald-500" />,
  ADMIN: <ShieldUser className="h-4 w-4 mr-2 text-rose-500" />,
};
const ChatItem = ({
  type,
  id,
  content,
  member,
  timestamps,
  fileUrl,
  fileMime,
  deleted,
  currentMember,
  readOnly = false,
  isUpdated,
  updatedAt,
  socketUrl,
  socketQuery,
  onEditSaved,
}: ChatItemProps) => {
  const [editSnapshot, setEditSnapshot] = useState<{ content: string; initialDraft: string; updatedAt: string } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const isEditing = editSnapshot !== null;
  const editButton = useRef<HTMLButtonElement>(null);
  const messageActionsButton = useRef<HTMLButtonElement>(null);
  const returnToEditorButton = useRef(false);
  useEffect(() => {
    if (!isEditing && returnToEditorButton.current) {
      returnToEditorButton.current = false;
      editButton.current?.focus();
    }
  }, [isEditing]);
  const {onOpen} = useModal()
  const params = useParams()
  const router = useRouter()
  const onMemberClick = () => {
    if(member.id === currentMember.id){
      return
  }
  router.push(`/servers/${params?.serverId}/conversations/${member.id}`)
}
  const contentForm = useForm<ContentFormData>({
    resolver: zodResolver(contentFormSchema),
    defaultValues: {
        content: content
    }
  })
  const isLoading = contentForm.formState.isSubmitting;
  const cancelEditing = useCallback(() => setEditSnapshot(null), []);

  useEffect(() => {
    if (!isEditing || isLoading) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelEditing();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cancelEditing, isEditing, isLoading]);

  const startEditing = () => {
    // Textarea values normalize CRLF and CR to LF, including after a user undoes a change.
    const initialDraft = content.replace(/\r\n?/g, "\n");
    contentForm.reset({ content: initialDraft });
    setEditError(null);
    returnToEditorButton.current = true;
    setEditSnapshot({ content, initialDraft, updatedAt });
  };

  const submitEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editSnapshot || isLoading) return;
    if (contentForm.getValues("content") === editSnapshot.initialDraft) {
      setEditSnapshot(null);
      return;
    }

    const conflict = "This message changed in another session. Copy your draft before reopening the editor.";
    if (updatedAt !== editSnapshot.updatedAt || content !== editSnapshot.content) {
      setEditError(conflict);
      return;
    }
    setEditError(null);
    void contentForm.handleSubmit(async (values) => {
      try {
        const url = qs.stringifyUrl({ url: `${socketUrl}/${id}`, query: socketQuery });
        const { data } = await axios.patch<PublicChatMessage>(url, { content: values.content, expectedUpdatedAt: editSnapshot.updatedAt });
        onEditSaved?.(data);
        setEditSnapshot(null);
      } catch (error) {
        setEditError(axios.isAxiosError(error) && error.response?.status === 409
          ? conflict
          : "Could not save your edit. Try again.");
      }
    })(event);
  };

  const handleEditKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    // Some browsers report keyCode 229 when composition is ending.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  const permission = messagePermissions(type, currentMember, member.id);
  const canDeleteMessage = !readOnly && !deleted && permission.remove;
  const canEditMessage = !readOnly && !deleted && permission.edit && !fileUrl;

  return (
    <div className="relative group flex items-center hover:bg-black/5 p-4 transition w-full">
      <div className="group flex w-full min-w-0 items-start gap-x-2">
        <div onClick={onMemberClick} className="cursor-pointer hover:drop-shadow-md transition">
          <UserAvatar src={member.profile.imageUrl} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-x-2">
            <div className="flex items-center">
              <p onClick={onMemberClick} className="font-semibold text-sm hover:underline cursor-pointer">
                {member.profile.name}
              </p>
              <ActionTooltip label={member.role}>
                <div className="ml-1">
                {roleIconMap[member.role]}
                </div>
              </ActionTooltip>
            </div>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {timestamps}
            </span>
          </div>
          {fileUrl && (
            <Attachment
              value={fileUrl}
              filename={content}
              mime={fileMime}
              onViewImage={(imageUrl, imageName) => onOpen("imageViewer", { imageUrl, imageName })}
            />
          )}
          {!fileUrl && !isEditing && (
            <p className={cn("wrap-anywhere whitespace-pre-wrap text-sm text-stone-600 dark:text-stone-300", deleted && "italic text-stone-500 dark:text-stone-400 text-xs mt-1")}>{content}
            {isUpdated && !deleted && (
                <span className="text-[10px] mx-2 text-stone-500 dark:text-stone-400">(edited)</span>
            )}
            </p>
          )}
          {!fileUrl && isEditing && (
            <Form {...contentForm}>
                <form className="flex w-full flex-wrap items-center gap-2 pt-2" onSubmit={submitEdit}>
                    <FormField control={contentForm.control} name="content" render={({field}) => (
                        <FormItem className="min-w-0 flex-1 basis-40">
                            <div className="relative w-full">
                                <FormControl>
                                    <Textarea aria-label="Edit message" autoFocus rows={1} onKeyDown={handleEditKeyDown} disabled={isLoading} className="p-2 bg-stone-200/90 dark:bg-stone-700/75 border-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 text-stone-600 dark:text-stone-200" placeholder="Edit message" {...field} />
                                </FormControl>
                            </div>
                            <FormMessage role="alert" />
                        </FormItem>
                    )}></FormField>
                    <div className="ml-auto flex shrink-0 gap-2">
                      <Button type="submit" disabled={isLoading} size="sm">Save</Button>
                      <Button type="button" disabled={isLoading} size="sm" variant="outline" onClick={cancelEditing}>
                        Cancel
                      </Button>
                    </div>
                </form>
                {editError && <p role="alert" className="mt-1 text-sm text-destructive">{editError}</p>}
                <span className="text-[10px] mt-1 text-stone-400">Esc to cancel, Enter to save, Shift+Enter for a new line</span>
            </Form>
          )}
        </div>
      </div>
      {(canEditMessage || canDeleteMessage) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={messageActionsButton} type="button" variant="ghost" size="icon" className="ml-1 shrink-0 self-start" aria-label="Message options">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canEditMessage && !isEditing && (
              <DropdownMenuItem onSelect={() => {
                editButton.current = messageActionsButton.current;
                startEditing();
              }}>
                <Edit /> Edit message
              </DropdownMenuItem>
            )}
            {canDeleteMessage && (
              <DropdownMenuItem variant="destructive" onSelect={() => onOpen("deleteMessage", {
                apiUrl: `${socketUrl}/${id}`, query: socketQuery, returnFocusTo: messageActionsButton.current ?? undefined,
              })}>
                <Trash /> Delete message
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};

export default ChatItem;
