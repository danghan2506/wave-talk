import { fetchCurrentProfile } from "@/lib/current-profile"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"

export async function PATCH(_req: Request, { params }: { params: Promise<{ serverId: string }> }) {
  try {
    const profile = await fetchCurrentProfile()
    if (!profile) return new NextResponse("Unauthorized", { status: 401 })
    const { serverId } = await params
    const result = await db.member.updateMany({
      where: { serverId, profileId: profile.id, leftAt: null, server: { profileId: { not: profile.id } } },
      data: { leftAt: new Date() },
    })
    if (!result.count) return new NextResponse("Membership unavailable", { status: 404 })
    return NextResponse.json({ id: serverId })
  } catch (error) {
    console.error("[SERVER_LEAVE]", error)
    return new NextResponse("Internal Server Error", { status: 500 })
  }
}
