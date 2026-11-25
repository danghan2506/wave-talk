import { NextApiRequest } from "next";
import { NextApiResponseServerIo } from "@/types/types";
import { fetchCurrentProfilePages } from "@/lib/current-profile-pages";
import { db } from "@/lib/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponseServerIo,
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const profile = await fetchCurrentProfilePages(req);
    const { content, fileUrl } = req.body;
    const { conversationId } = req.query;

    if (!profile) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (!conversationId || typeof conversationId !== "string") {
      return res.status(400).json({ error: "Conversation ID missing" });
    }

    if (!content) {
      return res.status(400).json({ error: "Content missing" });
    }

    // 1 query thay cho 2: vừa kiểm tra user thuộc conversation,
    // vừa lấy ra member.id của user trong conversation đó
    const member = await db.member.findFirst({
      where: {
        profileId: profile.id,
        OR: [
          {
            conversationsInitiated: {
              some: {
                id: conversationId
              }
            }
          },
          {
            conversationsReceived: {
              some: {
                id: conversationId
              }
            }
          }
        ]
      },
      select: {
        id: true
      }
    });
    if (!member) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const message = await db.directMessage.create({
      data: {
        content,
        fileUrl,
        conversationId,
        memberId: member.id,
      },
      include: {
        member: {
          include: {
            profile: true,
          }
        }
      }
    });

    const channelKey = `chat:${conversationId}:messages`;

    res?.socket?.server?.io?.emit(channelKey, message);

    return res.status(200).json(message);
  } catch (error) {
    console.log("[DIRECT_MESSAGES_POST]", error);
    return res.status(500).json({ message: "Internal Error" });
  }
}
