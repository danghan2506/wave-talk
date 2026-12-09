import { channelFormSchema } from "@/validation/form-schema"
import { Prisma } from "@/generated/prisma/client"
import { MemberRole } from "@/generated/prisma/enums"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"

export async function DELETE(req: Request, {params}: {params: Promise<{channeld: string}>}) {
    try {
        const profile = await fetchCurrentProfile()
        const {searchParams} = new URL(req.url)
        const serverId = searchParams.get("serverId")
        const {channeld: channelId} = await params
        if(!profile) return new NextResponse("Unauthorized", {status: 401})
        if(!serverId) return new NextResponse("Server ID is missing", {status: 401})
        if(!channelId) return new NextResponse("Channel ID is missing", {status: 401})    
        const deleteChannel = await db.server.update({
            where: {
                id: serverId,
                members: {
                    some: {
                        profileId: profile.id,
                        leftAt: null,
                        role: {
                            in: [MemberRole.ADMIN, MemberRole.MODERATOR]
                        }
                    }
                }
            },
            data: {
                channels: {
                    delete: {
                        id: channelId,
                        name: {
                            not: "general"
                        }
                    }
                }
            }
    })
    return NextResponse.json(deleteChannel) 
    } catch (error) {
        console.error("An error occured", error)
                return new NextResponse("Internal server error", {status: 500})
    }
}
export async function PATCH(req: Request, {params}: {params: Promise<{channeld: string}>}) {
    try {
        const profile = await fetchCurrentProfile()
        const {searchParams} = new URL(req.url)
        const serverId = searchParams.get("serverId")
        const {channeld: channelId} = await params
        if(!profile) return new NextResponse("Unauthorized", {status: 401})
        if(!serverId) return new NextResponse("Server ID is missing", {status: 401})
        if(!channelId) return new NextResponse("Channel ID is missing", {status: 401})
        const input = channelFormSchema.safeParse(await req.json().catch(() => null))
        if (!input.success) return new NextResponse(input.error.issues[0].message, { status: 400 })
        const { name, type } = input.data
        const deleteChannel = await db.server.update({
            where: {
                id: serverId,
                members: {
                    some: {
                        profileId: profile.id,
                        leftAt: null,
                        role: {
                            in: [MemberRole.ADMIN, MemberRole.MODERATOR]
                        }
                    }
                }
            },
            data: {
               channels: {
                update: {
                    where: {
                        id: channelId,
                        NOT: {
                            name: "general"
                        }
                    },
                    data: {
                        name, type
                    }
                }
               }
            }
    })
    return NextResponse.json(deleteChannel) 
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === "P2002") {
                return new NextResponse("A channel with this name and type already exists", { status: 409 })
            }
            if (error.code === "P2025") return new NextResponse("Channel or server not found", { status: 404 })
        }
        console.error("An error occured", error)
                return new NextResponse("Internal server error", {status: 500})
    }
}