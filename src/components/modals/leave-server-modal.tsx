"use client";
import { Dialog, DialogHeader, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "../ui/dialog";
import { useModal } from "@/hooks/use-modal-store";
import { useState } from "react";
import axios from "axios";
import { Button } from "../ui/button";
import { useRouter } from "next/navigation";
const LeaveServerModal = () => {
  const {isOpen, onClose, type, data } = useModal();
  const isModalOpen = isOpen && type === "leaveServer";
  const { server } = data;
  const router = useRouter()
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false);
  const handleLeave = async () => {
    if (!server) return
    try {
        setError("")
        setIsLoading(true)
        await axios.patch(`/api/servers/${server?.id}/leave`)
        onClose()
        router.refresh()
        router.push("/")
    } catch {
        setError("Could not leave the server. Try again.")
    }
    finally{
        setIsLoading(false)
    }
  }
  return (
    <Dialog open={isModalOpen} onOpenChange={(open) => { if (!open) { setError(""); onClose() } }}>
      <DialogContent returnFocusTo={data.returnFocusTo} className="gap-0 p-0">
        <DialogHeader className="pt-8 px-6">
          <DialogTitle className="text-2xl text-center font-bold">
            Leave server
          </DialogTitle>
          <DialogDescription className="text-center text-zinc-500">Are you sure you want to leave <span className="font-semibold text-emerald-500">{server?.name}</span>? Your messages will stay in the server.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="px-6 text-sm text-red-600">{error}</p>}
        <DialogFooter className="bg-muted px-6 py-4">
            <div className="flex items-center justify-between w-full">
                <Button disabled={isLoading} onClick={() => onClose()} variant="ghost">Cancel</Button>
                <Button disabled={isLoading} onClick={() => handleLeave()} variant="default">Confirm</Button>
            </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LeaveServerModal;
