-- Run on an isolated synthetic database before the attachment/channel names migration.
INSERT INTO "Profile" (id, "userId", name, "imageUrl", email, "updatedAt") VALUES
('attachment-owner', 'attachment-fixture-owner', 'Owner', '/owner.png', 'owner@example.invalid', '2026-12-01');
INSERT INTO "Server" (id, name, "imageUrl", "inviteCode", "profileId", "updatedAt") VALUES
('attachment-server', 'Fixture', '/server.png', 'attachment-fixture-code', 'attachment-owner', '2026-12-01');
INSERT INTO "Member" (id, role, "profileId", "serverId", "updatedAt") VALUES
('attachment-member', 'ADMIN', 'attachment-owner', 'attachment-server', '2026-12-01');

INSERT INTO "Channel" (id, name, type, "profileId", "serverId", "createdAt", "updatedAt")
SELECT id, name, type::"ChannelType", 'attachment-owner', 'attachment-server', created::timestamp, '2026-12-01'
FROM (VALUES
    ('general', 'general', 'TEXT', '2026-12-01'),
    ('general-old', ' General ', 'TEXT', '2026-11-30'),
    ('news', 'News', 'TEXT', '2026-12-01'),
    ('news-old', ' nEwS ', 'TEXT', '2026-12-02'),
    ('news-suffix', 'NEWS-2', 'TEXT', '2026-12-03'),
    ('news-audio', 'news', 'AUDIO', '2026-12-01'),
    ('long-audio', repeat(U&'\+01F3B5', 1000), 'AUDIO', '2026-12-01'),
    ('long-suffix', repeat(U&'\+01F3B5', 63) || '-2', 'AUDIO', '2026-12-01'),
    ('wide', (SELECT string_agg(md5(i::text), '' ORDER BY i) FROM generate_series(1, 256) AS i), 'TEXT', '2026-12-01')
) AS seed(id, name, type, created);

INSERT INTO "Message" (id, content, "fileUrl", "memberId", "channelId", "updatedAt") VALUES
('long-audio-message', 'Existing audio attachment', '/legacy.ogg', 'attachment-member', 'long-audio', '2026-12-01'),
('wide-message', 'Existing text', NULL, 'attachment-member', 'wide', '2026-12-01'),
('news-message', 'Existing news', NULL, 'attachment-member', 'news-old', '2026-12-01');

CREATE TEMP TABLE attachment_channels_before AS
SELECT to_jsonb(c) - 'name' AS row FROM "Channel" c WHERE "serverId" = 'attachment-server';
CREATE TEMP TABLE attachment_messages_before AS
SELECT to_jsonb(m) AS row FROM "Message" m WHERE "memberId" = 'attachment-member';
