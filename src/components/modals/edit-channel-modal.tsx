"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import qs from "query-string";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChannelType } from "@/generated/prisma/enums";
import { useModal } from "@/hooks/use-modal-store";
import { channelFormSchema, type ChannelFormData } from "@/validation/form-schema";

const channelTypeLabels = {
  [ChannelType.TEXT]: "Text",
  [ChannelType.AUDIO]: "Voice",
  [ChannelType.VIDEO]: "Video",
};

export default function EditChannelModal() {
  const { isOpen, onClose, type, data } = useModal();
  const { channel, server } = data;
  const isModalOpen = isOpen && type === "editChannel";
  const router = useRouter();
  const channelForm = useForm<ChannelFormData>({
    resolver: zodResolver(channelFormSchema),
    defaultValues: { name: "", type: ChannelType.TEXT },
  });
  const { reset, formState: { isSubmitting } } = channelForm;

  useEffect(() => {
    if (isModalOpen && channel) {
      reset({ name: channel.name, type: channel.type });
    }
  }, [channel, isModalOpen, reset]);

  const handleClose = () => {
    reset();
    onClose();
  };

  const onSubmit = async (values: ChannelFormData) => {
    if (!channel || !server) return;

    try {
      const url = qs.stringifyUrl({
        url: "/api/channels/" + channel.id,
        query: { serverId: server.id },
      });
      await axios.patch(url, values);
      router.refresh();
      handleClose();
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        channelForm.setError("name", { type: "server", message: "A channel with this name and type already exists" })
      } else {
        channelForm.setError("root", { message: "Could not save the channel. Try again." })
      }
    }
  };

  return (
    <Dialog
      open={isModalOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent returnFocusTo={data.returnFocusTo}>
        <DialogHeader>
          <DialogTitle>Edit Channel</DialogTitle>
          <DialogDescription>
            Changes are visible to members of this server.
          </DialogDescription>
        </DialogHeader>
        <Form {...channelForm}>
          <form onSubmit={channelForm.handleSubmit(onSubmit)} className="grid gap-6">
            <div className="grid gap-4">
              <FormField
                control={channelForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Channel name</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter channel name" disabled={isSubmitting} {...field} />
                    </FormControl>
                    <FormMessage role="alert" />
                  </FormItem>
                )}
              />
              <FormField
                control={channelForm.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Channel type</FormLabel>
                    <Select
                      disabled={isSubmitting}
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full" ref={field.ref} onBlur={field.onBlur}>
                          <SelectValue placeholder="Select a channel type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Object.entries(channelTypeLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            {channelForm.formState.errors.root?.message && (
              <p role="alert" className="text-sm text-destructive">{channelForm.formState.errors.root.message}</p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>Save</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
