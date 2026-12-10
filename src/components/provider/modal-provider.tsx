"use client"
import { useSyncExternalStore } from "react"
import CreateServerModal from "@/components/modals/create-server-modal"
import InviteModal from "@/components/modals/invite-modal"
import EditServerModal from "@/components/modals/edit-server-modal"
import ManageMembersModal from "@/components/modals/manage-members-modal"
import CreateChannelModal from "@/components/modals/create-channel-modal"
import ConfirmationModal from "@/components/modals/confirmation-modal"
import EditChannelModal from "@/components/modals/edit-channel-modal"
import MessageFileModal from "@/components/modals/message-file-modal"
import ImageViewerModal from "@/components/modals/image-viewer-modal"

export const ModalProvider = () => {
    const isMounted = useSyncExternalStore(
        () => () => {}, // subscribe (không cần subscribe gì)
        () => true,      // getSnapshot (client-side)
        () => false      // getServerSnapshot (server-side)
    )
    if(!isMounted) {return null}
    return (
        <>
            <CreateServerModal/>
            <InviteModal/>
            <EditServerModal/>
            <ManageMembersModal/>
            <CreateChannelModal/>
            <ConfirmationModal/>
            <EditChannelModal/>
            <MessageFileModal/>
            <ImageViewerModal/>
        </>
    )
}
