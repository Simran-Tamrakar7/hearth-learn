import { prisma } from "@/lib/prisma";
import { parseIdentifier } from "@/lib/identity";

/** Find a user by email (any case), phone (any format) or the `admin` username. */
export async function findUserByIdentifier(raw: string) {
  const id = parseIdentifier(raw);
  if (!id) return null;
  if (id.kind === "phone") {
    return prisma.user.findUnique({ where: { phone: id.value } });
  }
  return (
    (await prisma.user.findUnique({ where: { email: id.value } })) ??
    (await prisma.user.findUnique({ where: { email: id.value.toLowerCase() } }))
  );
}
