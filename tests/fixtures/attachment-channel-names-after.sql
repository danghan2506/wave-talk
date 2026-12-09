DO $$
BEGIN
    IF (SELECT array_agg(row ORDER BY row->>'id') FROM attachment_channels_before)
        IS DISTINCT FROM (SELECT array_agg(to_jsonb(c) - 'name' ORDER BY id)
                          FROM "Channel" c WHERE "serverId" = 'attachment-server')
        OR (SELECT array_agg(row ORDER BY row->>'id') FROM attachment_messages_before)
        IS DISTINCT FROM (SELECT array_agg(to_jsonb(m) - 'fileMime' ORDER BY id)
                          FROM "Message" m WHERE "memberId" = 'attachment-member')
    THEN RAISE EXCEPTION 'Channel IDs, timestamps, message history or channel references changed'; END IF;

    IF (SELECT array_agg(name ORDER BY id) FROM "Channel" WHERE "serverId" = 'attachment-server')
        IS DISTINCT FROM ARRAY[
            'general', 'general-2', repeat(U&'\+01F3B5', 63) || '-3', repeat(U&'\+01F3B5', 63) || '-2',
            'News', 'news', 'news-3', 'NEWS-2',
            (SELECT left(string_agg(md5(i::text), '' ORDER BY i), 254) FROM generate_series(1, 256) AS i) || '-2'
        ]
    THEN RAISE EXCEPTION 'Legacy names did not resolve in deterministic suffix order'; END IF;

    IF EXISTS (SELECT 1 FROM "Channel" WHERE "serverId" = 'attachment-server' AND octet_length(name) > 256)
    THEN RAISE EXCEPTION 'Legacy channel still exceeds the byte limit'; END IF;

    BEGIN
        UPDATE "Channel" SET name = ' nEwS ' WHERE id = 'news-old';
        RAISE EXCEPTION 'Database accepted a duplicate normalized name';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    BEGIN
        UPDATE "Channel" SET name = repeat(U&'\+01F3B5', 65) WHERE id = 'long-audio';
        RAISE EXCEPTION 'Database accepted an oversized name';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END $$;

SELECT id, octet_length(name) AS name_bytes FROM "Channel" WHERE "serverId" = 'attachment-server' ORDER BY id;
