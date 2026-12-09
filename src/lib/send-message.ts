import { Prisma } from "@/generated/prisma/client"
export { sendMessageSchema } from "@/validation/form-schema"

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
