import { Channel, ChannelType, Member, MemberRole, Profile, Server } from "@/generated/prisma/client";
import React from "react";
import type { Socket } from "net"
import type { Server as HttpServer } from "http"
import { NextApiResponse } from "next";
import {Server as SocketIOServer} from "socket.io"
export type SidebarMember = Pick<Member, "id" | "role"> & {
    profile: Pick<Profile, "name" | "imageUrl">
}
export type SidebarChannel = Pick<Channel, "id" | "name" | "type">
export type ModalServer = Pick<Server, "id" | "name"> & {
    imageUrl?: string
    inviteCode?: string
    members?: (SidebarMember & { isOwner: boolean, profile: { email: string } })[]
}
export interface ServerSearchProps {
    data: {
        label: string
        type: "channel" | "member"
        data: {
            icon: React.ReactNode
            name: string
            id: string
        }[] | undefined
    }[]
}
export interface ServerSectionProps {
    label?: string
    role?: string
    sectionType?: "channels" | "members"
    channelType?: ChannelType
    server?: ModalServer
}
export interface ServerChannelsProps {
    channel: SidebarChannel
    server: Pick<Server, "id" | "name">
    role?: MemberRole
}
export interface ServerMemberProps {
    member: SidebarMember
    serverId: string
}
export type NextApiResponseServerIo = NextApiResponse & {
    socket: Socket & {
        server : HttpServer & {
            io: SocketIOServer
        }
    }
}

