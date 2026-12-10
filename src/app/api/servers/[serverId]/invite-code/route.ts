import { randomUUID } from "node:crypto"
import { Prisma } from "@/generated/prisma/client"
import { fetchCurrentProfile } from "@/lib/current-profile"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"

export async function PATCH(_req: Request, { params }: { params: Promise<{ serverId: string }> }) {
  try {
    const profile = await fetchCurrentProfile()
    if (!profile) return new NextResponse("Unauthorized", { status: 401 })
    const { serverId } = await params
    const server = await db.server.update({
      where: {
        id: serverId,
        profileId: profile.id,
        members: { some: { profileId: profile.id, leftAt: null } },
      },
      select: { id: true, name: true, inviteCode: true },
      data: { inviteCode: randomUUID() },
    })
    return NextResponse.json(server)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return new NextResponse("Server unavailable", { status: 404 })
    }
    console.error("[SERVER_INVITE]", error)
    return new NextResponse("Could not generate a new invite link", { status: 500 })
  }
}
