-- Run on an isolated synthetic copy at the migration immediately before membership lifecycle.
INSERT INTO "Profile" (id, "userId", name, "imageUrl", email, "updatedAt") VALUES
('owner', 'clerk-owner', 'Owner', '/owner.png', 'owner@example.invalid', '2025-11-03'),
('reader', 'clerk-reader', 'Reader', '/reader.png', 'reader@example.invalid', '2025-11-03');
INSERT INTO "Server" (id, name, "imageUrl", "inviteCode", "profileId", "updatedAt") VALUES
('server-fixture', 'Fixture', '/server-original.png', 'fixture-code', 'owner', '2025-11-03');
INSERT INTO "Channel" (id, name, "profileId", "serverId", "updatedAt") VALUES
('fixture-channel', 'general', 'owner', 'server-fixture', '2025-11-03');
INSERT INTO "Member" (id, role, "profileId", "serverId", "createdAt", "updatedAt") VALUES
('a', 'ADMIN', 'owner', 'server-fixture', '2025-11-02', '2025-11-03'),
('a-duplicate', 'GUEST', 'owner', 'server-fixture', '2025-11-01', '2025-11-03'),
('b', 'MODERATOR', 'reader', 'server-fixture', '2025-11-02', '2025-11-03'),
('b-duplicate', 'GUEST', 'reader', 'server-fixture', '2025-11-01', '2025-11-03');
INSERT INTO "Conversation" (id, "memberOneId", "memberTwoId") VALUES
('dm-1', 'a', 'b'), ('dm-reverse', 'b', 'a'), ('dm-alias', 'b-duplicate', 'a-duplicate'),
('self-legacy', 'a-duplicate', 'a');
INSERT INTO "Message" (id, content, "fileUrl", "clientMessageId", "memberId", "channelId", "createdAt", "updatedAt") VALUES
('c1', 'Channel original', NULL, 'reused-client-key', 'a', 'fixture-channel', '2025-11-04', '2025-11-05'),
('c2', 'Channel attachment', '/fixture.png', 'reused-client-key', 'a-duplicate', 'fixture-channel', '2025-11-05', '2025-11-06'),
('c3', 'Channel visitor', NULL, NULL, 'b-duplicate', 'fixture-channel', '2025-11-04', '2025-11-04');
INSERT INTO "DirectMessage" (id, content, "fileUrl", "clientMessageId", "memberId", "conversationId", "createdAt", "updatedAt", deleted) VALUES
('m1', 'Owner forward', NULL, 'reused-client-key', 'a', 'dm-1', '2025-11-04', '2025-11-05', false),
('m2', 'Owner reverse', '/file.png', 'reused-client-key', 'a', 'dm-reverse', '2025-11-05', '2025-11-06', false),
('m3', 'Reader reverse', NULL, 'reused-client-key', 'b', 'dm-reverse', '2025-11-04', '2025-11-05', false),
('m4', 'Reader alias deleted', NULL, 'reused-client-key', 'b-duplicate', 'dm-alias', '2025-11-05', '2025-11-06', true),
('m5', 'Legacy self message', NULL, NULL, 'a-duplicate', 'self-legacy', '2025-11-04', '2025-11-05', false);

CREATE SCHEMA fixture;
CREATE VIEW fixture.channel_current AS
SELECT m.id, m.content, m."fileUrl", m."createdAt", m."updatedAt", m.deleted, m."channelId", a."profileId"
FROM "Message" m JOIN "Member" a ON a.id = m."memberId";
CREATE VIEW fixture.dm_current AS
SELECT m.id, m.content, m."fileUrl", m."createdAt", m."updatedAt", m.deleted, a."profileId",
       least(p."profileId", q."profileId") AS first_profile,
       greatest(p."profileId", q."profileId") AS second_profile
FROM "DirectMessage" m JOIN "Member" a ON a.id = m."memberId"
JOIN "Conversation" d ON d.id = m."conversationId"
JOIN "Member" p ON p.id = d."memberOneId"
JOIN "Member" q ON q.id = d."memberTwoId";
CREATE TABLE fixture.channel_before AS SELECT * FROM fixture.channel_current;
CREATE TABLE fixture.dm_before AS SELECT * FROM fixture.dm_current;
SELECT "channelId", count(*) FROM fixture.channel_before GROUP BY 1;
SELECT first_profile, second_profile, count(*) FROM fixture.dm_before GROUP BY 1, 2;
