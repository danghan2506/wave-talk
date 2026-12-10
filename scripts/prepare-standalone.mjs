import { cp } from "node:fs/promises"

// Next's standalone output expects static assets alongside the generated server.
await Promise.all([
  cp("public", ".next/standalone/public", { recursive: true }),
  cp(".next/static", ".next/standalone/.next/static", { recursive: true }),
])
