"use client";
import { MemberRole } from "@/generated/prisma/enums";
import { ModalServer } from "@/types/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { ChevronDown, LogOut, Settings, Trash, UserPlus, Users } from "lucide-react";
import { useModal } from "@/hooks/use-modal-store";
import { useRef, useSyncExternalStore } from "react";
interface ServerHeaderProps {
  server: ModalServer;
  inviteCode?: string;
  role?: MemberRole;
  isOwner: boolean;
}

const ServerHeader = ({ server, inviteCode, role, isOwner }: ServerHeaderProps) => {
  const isAdmin = role === MemberRole.ADMIN;
  const isModerator = isAdmin || role === MemberRole.MODERATOR;
  const {onOpen} = useModal()
  const trigger = useRef<HTMLButtonElement>(null)
  const openingConfirmation = useRef(false)
  const confirm = (action: "deleteServer" | "leaveServer") => {
    openingConfirmation.current = true
    onOpen(action, { server, returnFocusTo: trigger.current ?? undefined })
  }
      const isMounted = useSyncExternalStore(
          () => () => {},
          () => true,      
          () => false      
      )
      if(!isMounted) {return null}
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="focus:outline-none" asChild>
        <button ref={trigger} className="w-full text-md font-semibold px-3 flex items-center h-12 border-neutral-200 dark:border-neutral-800 border-b-2 hover:bg-zinc-700/10 dark:hover:bg-zinc-700/50 transition">
          {server?.name}
          <ChevronDown className="h-5 w-5 ml-auto" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onCloseAutoFocus={event => {
        if (openingConfirmation.current) {
          event.preventDefault()
          openingConfirmation.current = false
        }
      }} className="w-56 text-xs font-medium text-black dark:text-neutral-400 space-y-[2px]">
            {isModerator && inviteCode && (
                <DropdownMenuItem onClick={() => onOpen("invite", {server: { id: server.id, name: server.name, inviteCode }, canRotateInvite: isOwner})} className="text-indigo-500 dark:text-indigo-400 px-3 py-2 text-sm curosr-pointer">
                    Invite People
                <UserPlus className="h-4 w-4 ml-auto"/>
                </DropdownMenuItem>
                
            )}
            {isOwner && isAdmin && (
                <DropdownMenuItem onClick={() => onOpen("editServer", {server})} className="px-3 py-2 text-sm curosr-pointer">
                    Server settings
                <Settings className="h-4 w-4 ml-auto"/>
                </DropdownMenuItem>
            )}
            {isOwner && isAdmin && (
                <DropdownMenuItem onClick={() => onOpen("members", {server})} className="px-3 py-2 text-sm curosr-pointer">
                    Manage Members
                <Users className="h-4 w-4 ml-auto"/>
                </DropdownMenuItem>
            )}
            {isModerator && (
                <DropdownMenuItem onClick={() => onOpen("createChannel")} className="px-3 py-2 text-sm curosr-pointer">
                    Create Channel
                <Users className="h-4 w-4 ml-auto"/>
                </DropdownMenuItem>
            )}
            {isModerator && (
                <DropdownMenuSeparator/>
            )}
            {isOwner && isAdmin && (
                <DropdownMenuItem onSelect={() => confirm("deleteServer")} className="text-rose-500 px-3 py-2 text-sm curosr-pointer">
                    Delete Server
                <Trash className="h-4 w-4 ml-auto"/>
                </DropdownMenuItem>
            )}
            {!isOwner && (
                <DropdownMenuItem onSelect={() => confirm("leaveServer")} className="text-rose-500 px-3 py-2 text-sm curosr-pointer">
                    Leave Server
                <LogOut className="h-4 w-4 ml-auto"/>
                </DropdownMenuItem>
            )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ServerHeader;
