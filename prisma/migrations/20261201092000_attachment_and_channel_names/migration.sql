BEGIN;

ALTER TABLE "Message" ADD COLUMN "fileMime" TEXT;
ALTER TABLE "DirectMessage" ADD COLUMN "fileMime" TEXT;

-- Match the whitespace removed by JavaScript String.trim before comparing case-insensitively.
CREATE FUNCTION channel_name_key(value TEXT) RETURNS TEXT
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    RETURN lower(btrim(value, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'));

LOCK TABLE "Channel" IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
    duplicate RECORD;
    channel RECORD;
    suffix INTEGER;
    ending TEXT;
    base TEXT;
    prefix TEXT;
    candidate TEXT;
BEGIN
    -- Log the legacy collisions before changing any channel.
    FOR duplicate IN
        SELECT "serverId", type, channel_name_key(name) AS key, array_agg(id ORDER BY id) AS ids
        FROM "Channel"
        GROUP BY "serverId", type, channel_name_key(name)
        HAVING count(*) > 1
        ORDER BY "serverId", type, channel_name_key(name)
    LOOP
        RAISE NOTICE 'Duplicate channel name on server %, type %, key %, channel IDs %',
            duplicate."serverId", duplicate.type, duplicate.key, duplicate.ids;
    END LOOP;

    -- Preserve the canonical system channel and otherwise retain the oldest name.
    FOR channel IN
        SELECT * FROM (
            SELECT id, name, "serverId", type, channel_name_key(name) AS key,
                row_number() OVER (
                    PARTITION BY "serverId", type, channel_name_key(name)
                    ORDER BY (name = 'general') DESC, "createdAt", id COLLATE "C"
                ) AS position
            FROM "Channel"
        ) AS ranked
        WHERE position > 1 OR key = '' OR key = 'general' OR octet_length(name) > 256 OR octet_length(key) > 1024
        ORDER BY "serverId", type, key COLLATE "C", position
    LOOP
        IF channel.key = 'general' AND channel.type = 'TEXT' AND channel.position = 1 THEN
            UPDATE "Channel" SET name = 'general' WHERE id = channel.id;
            CONTINUE;
        END IF;

        base := coalesce(nullif(channel.key, ''), 'channel');
        suffix := 2;
        LOOP
            ending := '-' || suffix;
            -- Reserve space for the suffix and cut on character boundaries.
            prefix := left(base, 256 - octet_length(ending));
            WHILE octet_length(prefix) + octet_length(ending) > 256 LOOP
                prefix := left(prefix, -1);
            END LOOP;
            candidate := prefix || ending;
            EXIT WHEN NOT EXISTS (
                SELECT 1 FROM "Channel"
                WHERE "serverId" = channel."serverId" AND type = channel.type
                  AND channel_name_key(name) = channel_name_key(candidate)
            );
            suffix := suffix + 1;
        END LOOP;
        UPDATE "Channel" SET name = candidate WHERE id = channel.id;
    END LOOP;
END $$;

-- The application limits trimmed names to 256 UTF-8 bytes. Bound the indexed
-- form separately to account for case mapping under the database collation.
ALTER TABLE "Channel" ADD CONSTRAINT "Channel_name_bytes_check"
    CHECK (octet_length(name) <= 256 AND octet_length(channel_name_key(name)) <= 1024);

CREATE UNIQUE INDEX "Channel_serverId_type_normalized_name_key"
    ON "Channel" ("serverId", type, channel_name_key(name));

COMMIT;
