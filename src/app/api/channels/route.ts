import { channelFormSchema } from "@/validation/form-schema"
import { Prisma } from "@/generated/prisma/client"
import { MemberRole } from "@/generated/prisma/enums"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"

export async function POST(req: Request) {
    try {
         const profile = await fetchCurrentProfile()
         const {searchParams} = new URL(req.url)
         const serverId = searchParams.get("serverId")
            if(!profile) return new NextResponse("Unauthorized", {status: 401})
            if(!serverId) return new NextResponse("ServerId is missing", {status: 401})
            const input = channelFormSchema.safeParse(await req.json().catch(() => null))
            if (!input.success) return new NextResponse(input.error.issues[0].message, { status: 400 })
            const { name, type } = input.data
            const channel = await db.server.update({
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
                        create: {
                            profileId: profile.id,
                            name,
                            type
                        }
                    }
                }
            })
            return NextResponse.json(channel)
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