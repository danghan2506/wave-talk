import { serverFormSchema } from "@/validation/form-schema"
import {v4 as uuidv4} from "uuid"
import { fetchCurrentProfile } from "@/lib/current-profile";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { MemberRole } from "@/generated/prisma/enums";
export  async function POST(req: Request) {
    try {
        const profile = await fetchCurrentProfile()
        if(!profile) return new NextResponse("Unauthorized", {status: 401})
        const input = serverFormSchema.safeParse(await req.json().catch(() => null))
        if (!input.success) return new NextResponse(input.error.issues[0].message, { status: 400 })
        const { name, imageUrl } = input.data
        const server =  await db.server.create({
            data: {
                profileId: profile.id,
                name,
                imageUrl,
                inviteCode: uuidv4(),
                channels: {
                    create: [
                        {name: "general", profileId: profile.id}
                    ]
                },
                members: {
                    create: [
                        {profileId: profile.id, role: MemberRole.ADMIN}
                    ]
                }

            }
        })
        return NextResponse.json(server)
    } catch (error) {
        console.error("[SERVERS_POST]",error)
        return new NextResponse("Internal Server Error", {status: 500})
    }
}