import { Prisma } from "@/generated/prisma/client"
import { z } from "zod"
import { contentFormSchema } from "@/validation/form-schema"

export const sendMessageSchema = contentFormSchema.extend({
  fileUrl: z.string().nullish(),
  clientMessageId: z.uuid().optional(),
})

export async function createMessageOnce<Row>(
  clientMessageId: string | undefined,
  create: () => Promise<Row>,
  findExisting: (operationId: string) => Promise<Row | null>,
) {
  try {
    return { row: await create(), created: true }
  } catch (error) {
    if (clientMessageId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const row = await findExisting(clientMessageId)
      if (row) return { row, created: false }
    }
    throw error
  }
}
