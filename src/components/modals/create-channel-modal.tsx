"use client";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogContent,
  DialogTitle,
  DialogFooter,
} from "../ui/dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import qs from "query-string"
import { ChannelFormData, channelFormSchema } from "@/validation/form-schema";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import axios from "axios";
import { useParams, useRouter } from "next/navigation";
import { useModal } from "@/hooks/use-modal-store";
import { ChannelType } from "@/generated/prisma/enums";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEffect } from "react";
const CreateChannelModal = () => {
  const { isOpen, onClose, type, data } = useModal();
  const {channelType} = data
  const channelForm = useForm({
    resolver: zodResolver(channelFormSchema),
    defaultValues: {
      name: "",
      type: channelType || ChannelType.TEXT,
    },
  });
  const isModalOpen = isOpen && type === "createChannel";
  const isLoading = channelForm.formState.isSubmitting;
  const router = useRouter();
  const params = useParams()
  const channelTypeOptions = [
    {
      id: 1,
      value: ChannelType.TEXT,
      label: "Text Channel",
    },
    {
      id: 2,
      value: ChannelType.AUDIO,
      label: "Voice Channel",
    },
    {
      id: 3,
      value: ChannelType.VIDEO,
      label: "Video Channel",
    },
  ];
   useEffect(() => {
    if(channelType) {
      channelForm.setValue("type", channelType)
    }
    else{
      channelForm.setValue("type", ChannelType.TEXT)
    }
  }, [channelType, channelForm])
  const onSubmit = async (values: ChannelFormData) => {
    try {
      const url = qs.stringifyUrl({
        url: "/api/channels",
        query: {
            serverId: params?.serverId
        }
      }) 
      await axios.post(url, values);
      channelForm.reset();
      router.refresh();
      onClose()
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        channelForm.setError("name", { type: "server", message: "A channel with this name and type already exists" })
      } else {
        channelForm.setError("root", { message: "Could not create the channel. Try again." })
      }
    }
  };
  const handleClose = () => {
    channelForm.reset();
    onClose();
  };
  return (
    <Dialog open={isModalOpen} onOpenChange={handleClose}>
      <DialogContent className="gap-0 p-0">
        <DialogHeader className="pt-8 px-6">
          <DialogTitle className="text-2xl text-center font-bold">
            Create your channel
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-center">
            Let’s spin up a brand-new channel! Give it a fun name—don’t worry,
            you can tweak it later.
          </DialogDescription>
        </DialogHeader>
        <Form {...channelForm}>
          <form
            onSubmit={channelForm.handleSubmit(onSubmit)}
            className="space-y-8"
          >
            <div className="space-y-8 px-6">
              <FormField
                control={channelForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="uppercase text-xs font-bold text-muted-foreground">
                      Channel name
                    </FormLabel>
                    <FormControl>
                      <Input
                        disabled={isLoading}
                        className="bg-muted"
                        placeholder="Enter channel name"
                        {...field}
                      />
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
                      disabled={isLoading}
                      onValueChange={field.onChange}
                      value={field.value || ""}
                    >
                      <FormControl>
                        <SelectTrigger className="w-auto capitalize">
                          <SelectValue placeholder="Select a channel type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {channelTypeOptions.map((channel) => (
                          <SelectItem
                            key={channel.id}
                            value={channel.value}
                            className="capitalize"
                          >
                            {channel.value.toLowerCase()}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
            </div>
            {channelForm.formState.errors.root?.message && (
              <p role="alert" className="px-6 text-sm text-destructive">{channelForm.formState.errors.root.message}</p>
            )}
            <DialogFooter className="px-6 py-4">
              <Button variant={"default"} disabled={isLoading}>
                Create
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default CreateChannelModal;
