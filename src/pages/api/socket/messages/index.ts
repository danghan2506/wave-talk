import { fetchCurrentProfilePages } from "@/lib/current-profile-pages";
import { db } from "@/lib/db";
import { NextApiResponseServerIo } from "@/types/types";
import { NextApiRequest } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponseServerIo){
    if(req.method !== "POST"){
        return res.status(405).json({error: "Method not allowed"})
    }
    try {
        const profile = await fetchCurrentProfilePages(req)
        const {content, fileUrl} = req.body
        const {serverId, channelId} = req.query
        if(!profile) return res.status(401).json({error: "Unauthorized"})
        if(!content) return res.status(401).json({error: "Unauthorized"})
        if(!serverId || typeof serverId !== "string") return res.status(401).json({error: "Unauthorized"})
        if(!channelId || typeof channelId !== "string") return res.status(401).json({error: "Unauthorized"})

        // 1 query thay cho 3: kiểm tra user là member của server,
        // channel thuộc server đó và lấy luôn member.id
        const member = await db.member.findFirst({
            where: {
                serverId,
                profileId: profile.id,
                server: {
                    channels: {
                        some: {
                            id: channelId
                        }
                    }
                }
            },
            select: {
                id: true
            }
        })
        if(!member) {
            return res.status(404).json("Member or channel not found!")
        }

        const message = await db.message.create({
            data: {
                content,
                fileUrl,
                channelId,
                memberId: member.id
            },
            include: {
                member: {
                    include: {
                        profile: true
                    }
                }
            }
        })
        const channelKey = `chat:${channelId}:messages`
        // Phát tin nhắn mới đến tất cả các client đã kết nối qua Socket.io
        res?.socket?.server?.io.emit(channelKey, message)
        return res.status(200).json(message)
    } catch (error) {
        console.log("[MESSAGES_POST]", error)
        return res.status(500).json({error: "Internal error"})
    }
}
