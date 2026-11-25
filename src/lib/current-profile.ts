import { auth } from "@clerk/nextjs/server";
import { cache } from "react";
import { db } from "./db";

const getCurrentProfile = async () => {
    // auth() chỉ đọc userId từ session JWT đã verify ở middleware,
    // không gọi Clerk Backend API như currentUser()
    const { userId } = await auth()
    if (!userId) return null
    const profile = await db.profile.findUnique({
        where: {
            userId
        }
    })
    return profile
}

// cache() giúp nhiều server component trong cùng 1 request render
// (NavigationSidebar, ServerIdLayout, ServerSidebar, page...) chỉ gọi 1 lần
export const fetchCurrentProfile = cache(getCurrentProfile)
