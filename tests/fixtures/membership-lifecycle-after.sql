DO $$
BEGIN
    IF EXISTS (
        (SELECT * FROM fixture.channel_before EXCEPT ALL SELECT * FROM fixture.channel_current)
        UNION ALL
        (SELECT * FROM fixture.channel_current EXCEPT ALL SELECT * FROM fixture.channel_before)
    ) OR EXISTS (
        (SELECT * FROM fixture.dm_before EXCEPT ALL SELECT * FROM fixture.dm_current)
        UNION ALL
        (SELECT * FROM fixture.dm_current EXCEPT ALL SELECT * FROM fixture.dm_before)
    ) THEN RAISE EXCEPTION 'Message content, authorship, room group, timestamps or count changed'; END IF;

    IF (SELECT array_agg(id || ':' || role ORDER BY id) FROM "Member") IS DISTINCT FROM ARRAY['a:ADMIN', 'b:MODERATOR']
       OR (SELECT array_agg(id || ':' || "memberId" ORDER BY id) FROM "MembershipAlias") IS DISTINCT FROM ARRAY['a-duplicate:a', 'b-duplicate:b']
       OR (SELECT array_agg(id || ':' || "conversationId" ORDER BY id) FROM "ConversationAlias") IS DISTINCT FROM ARRAY['dm-alias:dm-1', 'dm-reverse:dm-1']
       OR (SELECT array_agg(id || ':' || "memberOneId" || ':' || "memberTwoId" ORDER BY id) FROM "Conversation") IS DISTINCT FROM ARRAY['dm-1:a:b', 'self-legacy:a:a']
       OR (SELECT array_agg(id ORDER BY id) FROM "DirectMessage" WHERE "clientMessageId" IS NOT NULL) IS DISTINCT FROM ARRAY['m1', 'm3']
       OR (SELECT array_agg(id ORDER BY id) FROM "Message" WHERE "clientMessageId" IS NOT NULL) IS DISTINCT FROM ARRAY['c1']
    THEN RAISE EXCEPTION 'Canonical records or legacy aliases are incorrect'; END IF;
END
$$;
SELECT "channelId", count(*) FROM fixture.channel_current GROUP BY 1;
SELECT first_profile, second_profile, count(*) FROM fixture.dm_current GROUP BY 1, 2;
