BEGIN;

ALTER TABLE "Member" ADD COLUMN "leftAt" TIMESTAMP(3);

CREATE TABLE "MembershipAlias" (
    "id" TEXT PRIMARY KEY,
    "memberId" TEXT NOT NULL REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "MembershipAlias_memberId_idx" ON "MembershipAlias"("memberId");

CREATE TABLE "ConversationAlias" (
    "id" TEXT PRIMARY KEY,
    "conversationId" TEXT NOT NULL REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ConversationAlias_conversationId_idx" ON "ConversationAlias"("conversationId");

-- Retain the earliest member at the highest existing role for each server/profile.
WITH ranked AS (
    SELECT id, first_value(id) OVER (
        PARTITION BY "serverId", "profileId" ORDER BY role, "createdAt", id COLLATE "C"
    ) AS survivor
    FROM "Member"
)
INSERT INTO "MembershipAlias" (id, "memberId")
SELECT id, survivor FROM ranked WHERE id <> survivor;

-- Resolve the complete pair using the surviving member IDs before changing either side.
CREATE TEMP TABLE conversation_merge ON COMMIT DROP AS
WITH mapped AS (
    SELECT c.id, coalesce(a."memberId", c."memberOneId") COLLATE "C" AS a,
                 coalesce(b."memberId", c."memberTwoId") COLLATE "C" AS b
    FROM "Conversation" c
    LEFT JOIN "MembershipAlias" a ON a.id = c."memberOneId"
    LEFT JOIN "MembershipAlias" b ON b.id = c."memberTwoId"
), canonical AS (
    SELECT id, least(a, b) AS first_id, greatest(a, b) AS second_id FROM mapped
)
SELECT id, first_id, second_id, min(id COLLATE "C") OVER (
    PARTITION BY first_id, second_id
) AS survivor
FROM canonical;

INSERT INTO "ConversationAlias" (id, "conversationId")
SELECT id, survivor FROM conversation_merge WHERE id <> survivor;

-- Separate original idempotency scopes can contain the same UUID. Preserve both rows
-- and keep the key on the earliest message in the resulting scope.
DROP INDEX "Message_memberId_channelId_clientMessageId_key";
DROP INDEX "DirectMessage_memberId_conversationId_clientMessageId_key";
DROP INDEX "Conversation_memberOneId_memberTwoId_key";

UPDATE "Message" m SET "memberId" = a."memberId"
FROM "MembershipAlias" a WHERE m."memberId" = a.id;

UPDATE "DirectMessage" m SET "memberId" = a."memberId"
FROM "MembershipAlias" a WHERE m."memberId" = a.id;

UPDATE "DirectMessage" m SET "conversationId" = a."conversationId"
FROM "ConversationAlias" a WHERE m."conversationId" = a.id;

DELETE FROM "Conversation" c USING "ConversationAlias" a WHERE c.id = a.id;

UPDATE "Conversation" c SET "memberOneId" = mapped.first_id, "memberTwoId" = mapped.second_id
FROM conversation_merge mapped
WHERE c.id = mapped.survivor AND mapped.id = mapped.survivor
  AND (c."memberOneId", c."memberTwoId") IS DISTINCT FROM (mapped.first_id, mapped.second_id);

DELETE FROM "Member" m USING "MembershipAlias" a WHERE m.id = a.id;

WITH ranked AS (
    SELECT id, row_number() OVER (
        PARTITION BY "memberId", "channelId", "clientMessageId" ORDER BY "createdAt", id COLLATE "C"
    ) AS position
    FROM "Message" WHERE "clientMessageId" IS NOT NULL
)
UPDATE "Message" m SET "clientMessageId" = NULL FROM ranked r WHERE m.id = r.id AND r.position > 1;

WITH ranked AS (
    SELECT id, row_number() OVER (
        PARTITION BY "memberId", "conversationId", "clientMessageId" ORDER BY "createdAt", id COLLATE "C"
    ) AS position
    FROM "DirectMessage" WHERE "clientMessageId" IS NOT NULL
)
UPDATE "DirectMessage" m SET "clientMessageId" = NULL FROM ranked r WHERE m.id = r.id AND r.position > 1;

CREATE UNIQUE INDEX "Member_serverId_profileId_key" ON "Member"("serverId", "profileId");
CREATE UNIQUE INDEX "Conversation_memberOneId_memberTwoId_key" ON "Conversation"("memberOneId", "memberTwoId");
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_canonical_members"
    CHECK ("memberOneId" COLLATE "C" <= "memberTwoId" COLLATE "C");
CREATE UNIQUE INDEX "Message_memberId_channelId_clientMessageId_key"
    ON "Message"("memberId", "channelId", "clientMessageId");
CREATE UNIQUE INDEX "DirectMessage_memberId_conversationId_clientMessageId_key"
    ON "DirectMessage"("memberId", "conversationId", "clientMessageId");

COMMIT;
