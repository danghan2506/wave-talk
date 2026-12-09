import { currentUser } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { db } from "./db"

export async function initialProfile(signInPath = "/sign-in") {
  const user = await currentUser()
  if (!user) redirect(signInPath)

  const where = { userId: user.id }
  const existing = await db.profile.findUnique({ where })
  if (existing) return existing
  return db.profile.upsert({
    where,
    create: {
      ...where,
      name: [user.firstName, user.lastName].filter(Boolean).join(" ") || "Participant",
      imageUrl: user.imageUrl,
      email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? "",
    },
    // Prisma uses the native PostgreSQL upsert when the update is nonempty.
    update: where,
  })
}
