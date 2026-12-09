import { Menu } from "lucide-react"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Button } from "./ui/button"
import NavigationSidebar from "./navigation-sidebar"
import ServerSidebar from "./server-sidebar"

const MobileToggle = ({ serverId }: { serverId: string }) => (
  <Sheet>
    <SheetTrigger asChild>
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation menu">
        <Menu />
      </Button>
    </SheetTrigger>
    <SheetContent side="left" className="flex gap-0 p-0" aria-describedby={undefined}>
      <SheetTitle className="sr-only">Server navigation</SheetTitle>
      <div className="w-[72px] shrink-0">
        <NavigationSidebar />
      </div>
      <ServerSidebar serverId={serverId} />
    </SheetContent>
  </Sheet>
)

export default MobileToggle
