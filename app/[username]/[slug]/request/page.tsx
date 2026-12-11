import type { Metadata } from "next";
import { Prisma } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { CreatorShell } from "@/components/creator-page/creator-shell";
import { TrackOnMount } from "@/components/creator-page/tracking";
import { asAccessMode } from "@/lib/access-mode";
import { getCurrentUser } from "@/lib/auth";
import { isGroupSession, seatsTaken } from "@/lib/booking";
import { prisma } from "@/lib/db";
import { asksIntake, intakeFormValues, readIntakeAnswers, readIntakeConfig } from "@/lib/intake";
import { creatorLegalHref, externalPolicyLine, PERSONAL_WAIVER_TEXT, personalWaiverKind, sellerStatement } from "@/lib/legal";
import { isPersonalMode } from "@/lib/site-mode";
import { effectivePriceCents, orderSaleMeta } from "@/lib/offers";
import { getPublicProduct } from "@/lib/product-page";
import { productPath } from "@/lib/public-paths";
import { renamedProductSlug } from "@/lib/renamed-slugs";
import { getRequestableProduct } from "@/lib/requests";
import { RequestForm } from "./request-form";
import { isContactOnly } from "@/lib/contact-only";
import { getT } from "@/lib/i18n/server";
import { productTopics } from "@/lib/course-categories";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Solicitud"), robots: { index: false } };
}

/** Formulario de solicitud (en vez de pagar): /{usuario}/{producto}/request. */
export default async function RequestPage({ params, searchParams }: { params: Promise<{ username: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { username, slug } = await params;
  const sp = await searchParams;
  const data = await getPublicProduct(username, slug);
  if (!data) {
    // Un nombre de antes (lib/renamed-slugs.ts): lleva al formulario del nombre nuevo.
    const renamed = renamedProductSlug(slug);
    const moved = renamed ? await getPublicProduct(username, renamed) : null;
    if (moved) redirect(productPath(username, moved.product, "request"));
    notFound();
  }
  // La ficha, en su dirección (en la web personal, en su sección: /sessions/<sesión>…).
  const productHref = productPath(username, data.product);
  // Lo gratuito con email y lo que se paga fuera se consiguen desde la ficha.
  // Las lecturas y las sesiones 1:1 se piden por email desde la ficha (lib/contact-only.ts).
  if (asAccessMode(data.product.accessMode) !== "PAID" || isContactOnly(data.product)) redirect(productHref);
  const user = await getCurrentUser();
  const isOwner = user?.id === data.creator.userId;
  const requestable = await getRequestableProduct(data.product.id);
  if (!requestable && !isOwner) notFound();
  const p = data.product;
  const statement = sellerStatement({ ...data.creator, displayName: data.config.displayName });
  const workshop =
    isGroupSession(p) && p.eventStartAt
      ? {
          startAt: p.eventStartAt.toISOString(),
          ownerTz: data.creator.timezone,
          seatsLeft: p.capacity == null ? null : Math.max(0, p.capacity - (await seatsTaken(prisma, p.id, { holds: true }))),
        }
      : null;
  const intakeCfg = readIntakeConfig(p.intake);
  const intake = asksIntake(p.type, p.deliveryMode, intakeCfg) ? intakeCfg : null;
  const lastIntake =
    intake && intake.birth !== "off" && user?.sessionVerified
      ? await prisma.order.findFirst({
          where: { creatorId: data.creator.id, buyerEmail: user.email, status: "PAID", NOT: { intake: { equals: Prisma.DbNull } } },
          orderBy: { createdAt: "desc" },
          select: { intake: true },
        })
      : null;
  const lastBirth = readIntakeAnswers(lastIntake?.intake)?.birth;
  const intakePrefill = lastBirth ? intakeFormValues({ v: 1, birth: lastBirth, answers: [] }) : undefined;

  return (
    <CreatorShell page="solicitud" username={username} config={data.config} allowCustom={data.allowCustom} personal={data.personal} signupsOnly={data.signupsOnly} sellerName={statement.name} showNewsletter={false}>
      <main className="mx-auto max-w-xl px-4 pb-16 pt-6 sm:pt-10">
        <RequestForm
          product={{
            id: p.id,
            type: p.type,
            title: p.title,
            courseCategory: p.courseCategory,
            emoji: p.emoji,
            imageUrl: p.imageUrl,
            topics: p.moonCircle ? ["LUNA"] : productTopics(p).filter((c) => c !== "ESPECIAL"),
            priceCents: effectivePriceCents(p),
            sale: orderSaleMeta(p),
            currency: p.currency,
            billingInterval: p.billingInterval,
            durationMin: p.durationMin,
            workshop,
            intake,
            intakePrefill,
            // Web personal: la casilla «quiero empezar ya» (lo digital y la membresía) o, en una sesión, su regla de
            // los 3 días (lib/legal.ts, como en «Condiciones y devoluciones»).
            waiverText: isPersonalMode() ? (personalWaiverKind(p.type, p.deliveryMode) ? PERSONAL_WAIVER_TEXT[personalWaiverKind(p.type, p.deliveryMode)!] : null) : null,
            policyLine: isPersonalMode() && p.type === "SESSION" ? externalPolicyLine("SESSION", false) : null,
          }}
          creatorName={data.config.displayName}
          avatarUrl={data.config.avatarUrl}
          seller={{ name: data.creator.legalName ?? data.config.displayName, legalHref: creatorLegalHref(username) }}
          productHref={productHref}
          texts={data.config.texts}
          // Mi página › Otras páginas: la dueña la ve para cambiar sus textos y su diseño (y su «Mensaje enviado»).
          // «diseno-vivo»: LIVE_DESIGN_PARAM (components/creator-page/live-design.tsx, un módulo de cliente).
          live={isOwner && sp["diseno-vivo"] !== undefined}
          previewSent={isOwner && sp.vista === "enviado" ? { name: "Laura", email: "laura@email.com" } : null}
        />
      </main>
      <TrackOnMount creatorId={data.creator.id} type="CHECKOUT_STARTED" productId={p.id} disabled={isOwner} />
    </CreatorShell>
  );
}
