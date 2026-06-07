import { ContactForm } from "@/components/finance/contact-form";
import { prisma } from "@/lib/prisma";

export default async function FinanceContactDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; contactId: string }>;
  searchParams?: Promise<{ returnTo?: string; returnLabel?: string }>;
}) {
  const { workspaceSlug, contactId } = await params;
  const resolved = (await searchParams) || {};
  const returnTo = resolved.returnTo || null;
  const returnLabel = resolved.returnLabel || "Back to customer confirmation";
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: { id: true },
  });
  const contact = workspace
    ? await prisma.financeContact.findFirst({
        where: {
          id: contactId,
          workspaceId: workspace.id,
        },
      })
    : null;

  if (!contact) {
    return (
      <section className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-16 text-center text-sm text-muted-foreground">
        This contact could not be found in this workspace.
      </section>
    );
  }

  const hasOppositeRole = Boolean(
    contact.roleGroupKey &&
      (await prisma.financeContact.findFirst({
        where: {
          workspaceId: contact.workspaceId,
          roleGroupKey: contact.roleGroupKey,
          contactType: contact.contactType === "CUSTOMER" ? "SUPPLIER" : "CUSTOMER",
          active: true,
        },
        select: { id: true },
      })),
  );

  return (
    <ContactForm
      contact={contact}
      hasOppositeRole={hasOppositeRole}
      returnTo={returnTo}
      returnLabel={returnLabel}
    />
  );
}
