"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import qs from "query-string";

import { useModal } from "@/hooks/use-modal-store";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";

type Confirmation = {
  title: string;
  description: string;
  confirm: () => Promise<unknown>;
  onSuccess?: () => void;
};

function ConfirmationDialog({
  action,
  onClose,
}: {
  action: Confirmation;
  onClose: () => void;
}) {
  const [isPending, setIsPending] = useState(false);
  const [hasError, setHasError] = useState(false);
  // Keep alerts opened from mobile navigation inside the sheet's focus scope.
  const [portalContainer] = useState(() =>
    document.querySelector<HTMLElement>('[data-slot="sheet-content"][data-state="open"]') ?? undefined,
  );

  const handleConfirm = async () => {
    if (isPending) return;

    setIsPending(true);
    setHasError(false);
    try {
      await action.confirm();
    } catch (error) {
      console.error(error);
      setHasError(true);
      setIsPending(false);
      return;
    }

    onClose();
    action.onSuccess?.();
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open, event) => {
        if (open) return;
        if (isPending) {
          event.cancel();
          return;
        }
        onClose();
      }}
    >
      <AlertDialogContent portalContainer={portalContainer}>
        <AlertDialogHeader>
          <AlertDialogTitle>{action.title}</AlertDialogTitle>
          <AlertDialogDescription>{action.description}</AlertDialogDescription>
        </AlertDialogHeader>
        {hasError && (
          <p role="alert" className="text-sm text-destructive">
            Something went wrong. Please try again.
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            type="button"
            variant="destructive"
            disabled={isPending}
            aria-busy={isPending}
            onClick={handleConfirm}
          >
            {isPending && <Spinner aria-hidden="true" />}
            {action.title}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function ConfirmationModal() {
  const { isOpen, type, data, onClose } = useModal();
  const router = useRouter();

  if (!isOpen) return null;

  const { server, channel, apiUrl, query } = data;
  const goHome = () => {
    router.refresh();
    router.push("/");
  };

  let action: Confirmation;
  switch (type) {
    case "deleteServer":
      if (!server) return null;
      action = {
        title: "Delete server",
        description: `This will permanently delete ${server.name}.`,
        confirm: () => axios.delete(`/api/servers/${server.id}`),
        onSuccess: goHome,
      };
      break;
    case "deleteChannel":
      if (!server || !channel) return null;
      action = {
        title: "Delete channel",
        description: `This will permanently delete #${channel.name}.`,
        confirm: () =>
          axios.delete(qs.stringifyUrl({
            url: `/api/channels/${channel.id}`,
            query: { serverId: server.id },
          })),
        onSuccess: () => {
          router.push(`/servers/${server.id}`);
          router.refresh();
        },
      };
      break;
    case "deleteMessage":
      if (!apiUrl) return null;
      action = {
        title: "Delete message",
        description: "This will permanently delete this message.",
        confirm: () => axios.delete(qs.stringifyUrl({ url: apiUrl, query })),
      };
      break;
    case "leaveServer":
      if (!server) return null;
      action = {
        title: "Leave server",
        description: `Are you sure you want to leave ${server.name}?`,
        confirm: () => axios.patch(`/api/servers/${server.id}/leave`),
        onSuccess: goHome,
      };
      break;
    default:
      return null;
  }

  return <ConfirmationDialog key={type} action={action} onClose={onClose} />;
}
