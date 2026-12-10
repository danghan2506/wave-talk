import { db } from "@/lib/db"

export async function findManagedServer(id: string, ownerId: string) {
  const server = await db.server.findUnique({
    where: { id, profileId: ownerId, members: { some: { profileId: ownerId, leftAt: null, role: "ADMIN" } } },
    select: {
      id: true, name: true, imageUrl: true,
      members: {
        where: { leftAt: null }, orderBy: { role: "asc" },
        select: {
          id: true, role: true, profileId: true,
          profile: { select: { name: true, imageUrl: true, email: true } },
        },
      },
    },
  })
  if (!server) return null
  return { ...server, members: server.members.map(({ profileId, ...member }) => ({
    ...member, isOwner: profileId === ownerId,
  })) }
}
