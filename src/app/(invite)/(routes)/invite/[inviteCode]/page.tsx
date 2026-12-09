import Link from "next/link"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { initialProfile } from "@/lib/initial-profile"
import { inviteAuthPath, authDestination } from "@/lib/invite-path"
import { joinWithInvite } from "@/lib/membership"

function ExpiredInvite() {
  return (
    <main className="mx-auto max-w-md p-8 text-center">
      <h1 className="text-xl font-semibold">Invite unavailable</h1>
      <p className="mt-3">This invite link is invalid or has expired. Ask a server member for a new link.</p>
      <Link className="mt-4 inline-block underline" href="/">Return home</Link>
    </main>
  )
}

export default async function InviteCodePage({ params }: { params: Promise<{ inviteCode: string }> }) {
  const inviteCode = authDestination((await params).inviteCode)
  if (!inviteCode || !await db.server.findUnique({ where: { inviteCode }, select: { id: true } })) {
    return <ExpiredInvite />
  }

  const profile = await initialProfile(inviteAuthPath("sign-in", inviteCode))
  const server = await joinWithInvite(inviteCode, profile.id)
  if (!server) return <ExpiredInvite />
  return redirect(`/servers/${server.id}`)
}
