"use client"
import type { ChannelType } from "@/generated/prisma/enums"
import type { ModalServer, SidebarChannel } from "@/types/types"
import { createContext, createElement, useContext, useState, type ReactNode } from "react"
import { createStore, useStore } from "zustand"

// Modal types including new imageViewer for lightbox
export type ModalType = "createServer" | "invite"  | "editServer" | "members" | "createChannel" | "leaveServer" | "deleteServer" | "deleteChannel" | "editChannel" | "messageFile" | "deleteMessage" | "imageViewer"

interface ModalStore {
    type: ModalType | null,
    data: ModalData,
    isOpen: boolean,
    onOpen : (type: ModalType, data?: ModalData) => void,
    replaceData: (previous: ModalData, next: ModalData) => void,
    onClose: () => void
}

interface ModalData {
    server?: ModalServer,
    canRotateInvite?: boolean,
    returnFocusTo?: HTMLElement,
    channel?: SidebarChannel,
    channelType?: ChannelType,
    apiUrl?: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query?: Record<string, any>;
    // Image viewer data
    imageUrl?: string;
    imageName?: string;
}

const createModalStore = () => createStore<ModalStore>((set) => ({
    type: null,
    isOpen: false,
    data: {},
    onOpen: (type, data={}) => set({isOpen: true, type, data}),
    replaceData: (previous, next) => set(state => state.isOpen && state.data === previous ? { data: next } : state),
    onClose: () => set({type: null, isOpen: false})
}))
const ModalContext = createContext<ReturnType<typeof createModalStore> | null>(null)

export function ModalStoreProvider({ children }: { children?: ReactNode }) {
    const [store] = useState(createModalStore)
    return createElement(ModalContext.Provider, { value: store }, children)
}

const all = (state: ModalStore) => state
export function useModal(): ModalStore
export function useModal<T>(select: (state: ModalStore) => T): T
export function useModal<T>(select?: (state: ModalStore) => T) {
    const store = useContext(ModalContext)
    if (!store) throw Error("ModalStoreProvider is required")
    return useStore<ReturnType<typeof createModalStore>, T | ModalStore>(store, select ?? all)
}
