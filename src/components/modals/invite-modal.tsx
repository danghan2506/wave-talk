"use client";
import { Dialog, DialogHeader, DialogContent, DialogTitle } from "../ui/dialog";
import { useModal } from "@/hooks/use-modal-store";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Check, Copy, RefreshCcw } from "lucide-react";
import { useOrigin } from "@/hooks/use-origin";
import { useState } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
const InviteModal = () => {
  const {onOpen, isOpen, onClose, type, data } = useModal();
  const isModalOpen = isOpen && type === "invite";
  const { server, canRotateInvite } = data;
  const origin = useOrigin();
  const router = useRouter();
  const [copiedUrl, setCopiedUrl] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const inviteUrl = server && origin ? `${origin}/invite/${server.inviteCode}` : "";
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setError("");
      setCopiedUrl(inviteUrl);
      setTimeout(() => setCopiedUrl(current => current === inviteUrl ? "" : current), 1000);
    } catch {
      setCopiedUrl("");
      setError("Could not copy the link. Select and copy it manually.");
    }
  };
  const onNewInviteLink = async () => {
    if (!server || !canRotateInvite) return;
    try {
        setError("");
        setIsLoading(true)
        const newInviteLink = await axios.patch(`/api/servers/${server?.id}/invite-code`)
        const current = useModal.getState();
        if (current.type === "invite" && current.data.server?.id === server.id) {
          onOpen("invite", { server: newInviteLink.data, canRotateInvite });
        }
        router.refresh();
    } catch {
        setError("Could not generate a new invite link. Try again.");
    }
    finally{
        setIsLoading(false)
    }
  }
  return (
    <Dialog open={isModalOpen} onOpenChange={open => { if (!open) { setCopiedUrl(""); setError(""); onClose(); } }}>
      <DialogContent className="bg-white text-black p-0 overflow-hidden">
        <DialogHeader className="pt-8 px-6">
          <DialogTitle className="text-2xl text-center font-bold">
            Invite your friends
          </DialogTitle>
        </DialogHeader>
        <div className="p-6">
          <Label className="uppercase text-xs font-bold text-zinc-500 dark:text-secondary/70">
            Server invite link
          </Label>
          <div className="flex items-center mt-2 gap-x-2">
            <Input
              disabled={isLoading}
              className="bg-zinc-300/50 border-0 focus-visible:ring-0 text-black focus-visible:ring-offset-0"
              value={inviteUrl}
              readOnly
            ></Input>
            <Button disabled={isLoading || !origin || !server} size="icon" onClick={onCopy} aria-label={copiedUrl && copiedUrl === inviteUrl ? "Link copied" : "Copy invite link"}>
              {copiedUrl && copiedUrl === inviteUrl ? <Check /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
          {canRotateInvite && <Button
            disabled={isLoading}
            variant="link"
            size="sm"
            className="text-xs text-neutral-600 mt-4"
            onClick={onNewInviteLink}
          >
            Generate a new link
            <RefreshCcw className="w-4 h-4 ml-2" />
          </Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default InviteModal;
