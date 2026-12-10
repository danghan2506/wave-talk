import { ChannelType, MemberRole } from "@/generated/prisma/enums";
import { fetchCurrentProfile } from "@/lib/current-profile";
import { findManagedServer } from "@/lib/managed-server";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import ServerHeader from "./server-header";
import { ScrollArea } from "./ui/scroll-area";
import ServerSearch from "./server-search";
import {
  MessageSquareMore,
  Mic,
  ShieldUser,
  User,
  UserStar,
  Video,
} from "lucide-react";
import { Separator } from "./ui/separator";
import ServerSection from "./server-section";
import ServerChannel from "./server-channel";
import ServerMember from "./server-member";
interface ServerSidebarProps {
  serverId: string;
}
const ServerSidebar = async ({ serverId }: ServerSidebarProps) => {
  const profile = await fetchCurrentProfile();
  const iconMap = {
    [ChannelType.TEXT]: <MessageSquareMore className="mr-2 h-4 w-4" />,
    [ChannelType.AUDIO]: <Mic className="mr-2 h-4 w-4" />,
    [ChannelType.VIDEO]: <Video className="mr-2 h-4 w-4" />,
  };
  const roleIconMap = {
    [MemberRole.GUEST]: <User className="h-4 w-4 mr-2 text-emerald-500" />,
    [MemberRole.MODERATOR]: (
      <UserStar className="h-4 w-4 mr-2 text-emerald-500" />
    ),
    [MemberRole.ADMIN]: (
      <ShieldUser className="h-4 w-4 mr-2 text-rose-500" />
    ),
  };
  if (!profile) return redirect("/");
  const server = await db.server.findUnique({
    where: {
      id: serverId,
      members: { some: { profileId: profile.id, leftAt: null } },
    },
    select: {
      id: true, name: true, profileId: true,
      channels: {
        select: { id: true, name: true, type: true },
        orderBy: {
          createdAt: "asc",
        },
      },
      members: {
        where: { leftAt: null },
        select: {
          id: true, role: true, profileId: true,
          profile: { select: { name: true, imageUrl: true } },
        },
        orderBy: {
          role: "asc",
        },
      },
    },
  });
  // If the server wasn't found, redirect (prevents passing `null` to ServerHeader)
  if (!server) return redirect("/");
  //   looking for all channel that has type = text
  const textChannels = server?.channels.filter(
    (channel) => channel.type === ChannelType.TEXT
  );
  const audioChannels = server?.channels.filter(
    (channel) => channel.type === ChannelType.AUDIO
  );
  const videoChannels = server?.channels.filter(
    (channel) => channel.type === ChannelType.VIDEO
  );
  const viewer = server.members.find(member => member.profileId === profile.id);
  if (!viewer) return redirect("/");
  const members = server.members.filter(member => member.id !== viewer.id)
    .map(({ id, role, profile }) => ({ id, role, profile }));
  const role = viewer.role;
  const isOwner = server.profileId === profile.id;
  const summary = { id: server.id, name: server.name };
  const managed = isOwner && role === MemberRole.ADMIN ? await findManagedServer(server.id, profile.id) : null;
  const invite = role === MemberRole.GUEST ? null : await db.server.findUnique({
    where: { id: server.id, members: { some: {
      profileId: profile.id, leftAt: null, role: { in: [MemberRole.ADMIN, MemberRole.MODERATOR] },
    } } },
    select: { inviteCode: true },
  });
  return (
    <div className="flex flex-col h-full min-w-0 text-primary w-full dark:bg-[#2B2D31] bg-[#F2F3F5]">
      <ServerHeader server={managed ?? summary} inviteCode={invite?.inviteCode} role={role} isOwner={isOwner} />
      <ScrollArea className="flex-1 px-3">
        <div className="mt-2">
          <ServerSearch
            data={[
              {
                label: "Text Channels",
                type: "channel",
                data: textChannels?.map((channel) => ({
                  id: channel.id,
                  name: channel.name,
                  icon: iconMap[channel.type],
                })),
              },
              {
                label: "Voice Channels",
                type: "channel",
                data: audioChannels?.map((channel) => ({
                  id: channel.id,
                  name: channel.name,
                  icon: iconMap[channel.type],
                })),
              },
              {
                label: "Video Channels",
                type: "channel",
                data: videoChannels?.map((channel) => ({
                  id: channel.id,
                  name: channel.name,
                  icon: iconMap[channel.type],
                })),
              },
               {
            label: "Members",
            type: "member",
            data: members?.map((member) => ({
                id: member.id,
                name: member.profile.name,
                icon: roleIconMap[member.role]
            }))
              }
            ]}
          />
        </div>
        <Separator className="bg-stone-300 dark:bg-stone-700 rounded-md my-2"/>
        
         {textChannels?.length > 0 && (
         <div className="mb-2">
            <ServerSection sectionType="channels" channelType={ChannelType.TEXT} role={role} label="Text Channels"/>
            <div className="space-y-[2px]">
            {textChannels.map((channel) => (
              <ServerChannel key={channel.id} channel={channel} role={role} server={summary}/>
            ))}
            </div>
          </div>
        )}
         {audioChannels?.length > 0 && (
         <div className="mb-2">
            <ServerSection sectionType="channels" channelType={ChannelType.AUDIO} role={role} label="Voice Channels"/>
            <div className="space-y-[2px]">
            {audioChannels.map((channel) => (
              <ServerChannel key={channel.id} channel={channel} role={role} server={summary}/>
            ))}
            </div>
          </div>
        )}
         {videoChannels?.length > 0 && (
         <div className="mb-2">
            <ServerSection sectionType="channels" channelType={ChannelType.VIDEO} role={role} label="Video Channels"/>
            <div className="space-y-[2px]">
            {videoChannels.map((channel) => (
              <ServerChannel key={channel.id} channel={channel} role={role} server={summary}/>
            ))}
            </div>
          </div>
        )}
        {members?.length > 0 && (
         <div className="mb-2">
            <ServerSection sectionType="members" role={role} label="Members" server={managed ?? undefined}/>
            <div className="space-y-[2px]">
            {members.map((member) => (
              <ServerMember key={member.id} member={member} serverId={server.id}/>
            ))}
            </div>
          </div>
        )}
        
      </ScrollArea>
    </div>
  );
};

export default ServerSidebar;
