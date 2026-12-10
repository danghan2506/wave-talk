import { MemberRole } from "@/generated/prisma/enums"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { findManagedServer } from "@/lib/managed-server"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"

type Params = { params: Promise<{ memberId: string }> }

async function updateMember(req: Request, { params }: Params, remove: boolean) {
  try {
    const profile = await fetchCurrentProfile()
    if (!profile) return new NextResponse("Unauthorized", { status: 401 })
    const serverId = new URL(req.url).searchParams.get("serverId")
    const { memberId } = await params
    if (!serverId || !memberId) return new NextResponse("Missing identifier", { status: 400 })

    const data = remove ? { leftAt: new Date() } : { role: (await req.json().catch(() => null))?.role as MemberRole }
    if (!remove && !Object.values(MemberRole).includes(data.role!)) {
      return new NextResponse("Invalid role", { status: 400 })
    }
    const activeOwner = {
      profileId: profile.id,
      members: { some: { profileId: profile.id, leftAt: null, role: MemberRole.ADMIN } },
    }
    const updated = await db.member.updateMany({
      where: {
        id: memberId, serverId, leftAt: null,
        profileId: { not: profile.id },
        server: activeOwner,
      },
      data,
    })
    if (!updated.count) return new NextResponse("Membership unavailable", { status: 404 })
    const server = await findManagedServer(serverId, profile.id)
    if (!server) return new NextResponse("Membership unavailable", { status: 404 })
    return NextResponse.json(server)
  } catch (error) {
    console.error("[SERVER_MEMBER]", error)
    return new NextResponse("Could not update membership", { status: 500 })
  }
}

export function PATCH(req: Request, context: Params) {
  return updateMember(req, context, false)
}

export function DELETE(req: Request, context: Params) {
  return updateMember(req, context, true)
}
