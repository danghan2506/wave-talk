import { Channel, ChannelType, Server } from "@/generated/prisma/client"
import {create} from "zustand"

// Modal types including new imageViewer for lightbox
export type ModalType = "createServer" | "invite"  | "editServer" | "members" | "createChannel" | "leaveServer" | "deleteServer" | "deleteChannel" | "editChannel" | "messageFile" | "deleteMessage" | "imageViewer"

interface ModalStore {
    type: ModalType | null,
    data: ModalData,
    isOpen: boolean,
    onOpen : (type: ModalType, data?: ModalData) => void,
    onClose: () => void
}

interface ModalData {
    server?: Server,
    canRotateInvite?: boolean,
    returnFocusTo?: HTMLElement,
    channel?: Channel,
    channelType?: ChannelType,
    apiUrl?: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query?: Record<string, any>;
    // Image viewer data
    imageUrl?: string;
    imageName?: string;
}

export const useModal = create<ModalStore>((set) => ({
    type: null,
    isOpen: false,
    data: {},
    onOpen: (type, data={}) => set({isOpen: true, type, data}),
    onClose: () => set({type: null, isOpen: false})
}))