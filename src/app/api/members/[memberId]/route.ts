import { MemberRole } from "@/generated/prisma/enums"
import { fetchCurrentProfile } from "@/lib/current-profile"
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

    const data = remove ? { leftAt: new Date() } : { role: (await req.json())?.role as MemberRole }
    if (!remove && !Object.values(MemberRole).includes(data.role!)) {
      return new NextResponse("Invalid role", { status: 400 })
    }
    const activeOwner = {
      profileId: profile.id,
      members: { some: { profileId: profile.id, leftAt: null } },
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
    const server = await db.server.findUnique({
      where: { id: serverId, ...activeOwner },
      include: {
        members: { where: { leftAt: null }, include: { profile: true }, orderBy: { role: "asc" } },
      },
    })
    if (!server) return new NextResponse("Membership unavailable", { status: 404 })
    return NextResponse.json(server)
  } catch (error) {
    console.error("[SERVER_MEMBER]", error)
    return new NextResponse("Membership unavailable", { status: 404 })
  }
}

export function PATCH(req: Request, context: Params) {
  return updateMember(req, context, false)
}

export function DELETE(req: Request, context: Params) {
  return updateMember(req, context, true)
}
