import { randomUUID } from "node:crypto"
import { db } from "./db"

export async function joinWithInvite(inviteCode: string, profileId: string) {
  // Lock the matching server row so link rotation and this join are ordered.
  // An active membership is left untouched. A returning member rejoins as a guest.
  const [server] = await db.$queryRaw<{ id: string }[]>`
    WITH invited_server AS (
      SELECT id FROM "Server" WHERE "inviteCode" = ${inviteCode} FOR SHARE
    ), joined AS (
      INSERT INTO "Member" (id, "serverId", "profileId", "updatedAt")
      SELECT ${randomUUID()}, id, ${profileId}, CURRENT_TIMESTAMP FROM invited_server
      ON CONFLICT ("serverId", "profileId") DO UPDATE
      SET "leftAt" = NULL, role = 'GUEST', "updatedAt" = CURRENT_TIMESTAMP
      WHERE "Member"."leftAt" IS NOT NULL
    )
    SELECT id FROM invited_server
  `
  return server
}
