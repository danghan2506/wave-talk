import type { NextApiRequest } from "next"
import type { NextApiResponseServerIo } from "@/types/types"
import ioHandler from "./socket"

export default function bootstrap(req: NextApiRequest, res: NextApiResponseServerIo) {
  if (req.method !== "GET") return res.status(405).end()
  res.setHeader("Cache-Control", "no-store")
  return ioHandler(req, res)
}
