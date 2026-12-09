ALTER TABLE "Message" ADD COLUMN "clientMessageId" TEXT;
ALTER TABLE "DirectMessage" ADD COLUMN "clientMessageId" TEXT;

CREATE UNIQUE INDEX "Message_memberId_channelId_clientMessageId_key"
ON "Message"("memberId", "channelId", "clientMessageId");

CREATE UNIQUE INDEX "DirectMessage_memberId_conversationId_clientMessageId_key"
ON "DirectMessage"("memberId", "conversationId", "clientMessageId");

CREATE INDEX "Message_channelId_createdAt_id_idx" ON "Message"("channelId", "createdAt", "id");
CREATE INDEX "DirectMessage_conversationId_createdAt_id_idx" ON "DirectMessage"("conversationId", "createdAt", "id");

DROP INDEX "Message_channelId_idx";
DROP INDEX "DirectMessage_conversationId_idx";
