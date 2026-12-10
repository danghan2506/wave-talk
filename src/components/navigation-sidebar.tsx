import { fetchCurrentProfile } from "@/lib/current-profile";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Separator } from "./ui/separator";
import { ScrollArea } from "./ui/scroll-area";
import SidebarItem from "./navigation-item";
import { ModeToggle } from "./mode-toggle";
import { UserButton } from "@clerk/nextjs";
import NavigationAction from "./navigation-action";

const NavigationSidebar = async () => {
  const profile = await fetchCurrentProfile();
  if (!profile) redirect("/");
  const servers = await db.server.findMany({
    select: { id: true, name: true, imageUrl: true },
    where: {
      members: {
        some: {
          profileId: profile.id,
          leftAt: null,
        },
      },
    },
  });
  return (
    <div className="space-y-4 flex flex-col items-center h-full text-primary w-full dark:bg-[#1E1F22] bg-[#E3E5E8] py-3">
        <NavigationAction/>
        <Separator className="h-[2px] bg-zinc-300 dark:bg-zinc-700 rounded-md w-100 mx-auto"/>
        <ScrollArea className="flex-1 w-full">
          {servers.map((server) => (
            <div key={server.id} className="mb-4">
              <SidebarItem id={server.id} name={server.name} imageUrl={server.imageUrl}></SidebarItem>
            </div>
          ))}
        </ScrollArea>
        <div className="pb-3 mt-auto flex items-center flex-col gap-y-4">
          <ModeToggle/>
          <UserButton afterSignOutUrl="/" appearance={{
            elements: {
              avatarBox: "h-[48px] w-[48px]"
            }
          }}/>
        </div>
    </div>
  );
};

export default NavigationSidebar;
