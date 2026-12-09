import { clerkMiddleware , createRouteMatcher} from '@clerk/nextjs/server'
const isRoutePublic = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)', '/invite/(.*)', "/api/uploadthing"])
export default clerkMiddleware(async (auth, req) => {
  // The token handler checks the session and returns its own JSON 401.
  if (req.nextUrl.pathname !== "/api/token" && !isRoutePublic(req)) {
    await auth.protect()
  }

})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
