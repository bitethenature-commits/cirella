import { Mail, MailOpen, Reply } from "lucide-react";
import { DeleteButton } from "@/components/ui/delete-button";
import { prisma } from "@/lib/db";
import { Tr } from "@/lib/i18n/client-panel";
import { PersonDot } from "../ui";
import { deleteMessageAction, markMessageAction } from "./mensajes-actions";
import { ago } from "./solicitudes";

export type ContactMessageRow = { id: string; name: string; email: string; message: string; page: string | null; readAt: Date | null; createdAt: Date };

/**
 * Una carta de «Escríbeme» (components/creator-page/contact-actions.ts): quién, desde qué página, cuándo y su mensaje,
 * con «Responder» (su correo, con el email de ella), «Leída» (o «Nueva» otra vez) y «Borrar» (a la Papelera).
 */
export function MessageRow({ m, back }: { m: ContactMessageRow; back: string }) {
  const unread = !m.readAt;
  const subject = `Re: ${m.page ?? "tu mensaje"}`;
  return (
    <li className="px-4 py-4 sm:px-5" data-contact-message={unread ? "nueva" : "leida"}>
      <div className="flex flex-wrap items-start gap-3">
        <PersonDot name={m.name} email={m.email} className="h-9 w-9 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="font-semibold">{m.name}</span>
            <span className="truncate text-muted">{m.email}</span>
            {unread && <span className="rounded-full bg-[#B4473C] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-white"><Tr s={"Nuevo"} /></span>}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {m.page && (
              <>
                <Tr s={"Desde"} />{" "}«{m.page}» ·{" "}
              </>
            )}
            {ago(m.createdAt)}
          </p>
          <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-line/40 px-4 py-3 text-[0.95rem] leading-relaxed">{m.message}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <a href={`mailto:${m.email}?subject=${encodeURIComponent(subject)}`} className="btn btn-outline btn-sm">
          <Reply className="h-3.5 w-3.5" />{" "}<Tr s={"Responder"} /></a>
        <form action={markMessageAction}>
          <input type="hidden" name="id" value={m.id} />
          <input type="hidden" name="back" value={back} />
          {!unread && <input type="hidden" name="nueva" value="1" />}
          <button className="btn btn-ghost btn-sm">
            {unread ? <MailOpen className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}{" "}<Tr s={unread ? "Leída" : "Marcar como nueva"} /></button>
        </form>
        <DeleteButton
          action={deleteMessageAction}
          id={m.id}
          fields={{ back }}
          variant="link"
          what={m.name}
          message={`¿Borrar el mensaje de ${m.name}? Va a la Papelera de Personas, por si te equivocas.`}
        />
      </div>
    </li>
  );
}

const SELECT = { id: true, name: true, email: true, message: true, page: true, readAt: true, createdAt: true } as const;

/**
 * Personas › Mensajes: las cartas nuevas arriba (con su número en rojo) y, plegadas, las ya leídas. También te llegan
 * por email; si respondes a ese email, le llega a ella.
 */
export async function Messages({ creatorId, back }: { creatorId: string; back: string }) {
  const [unread, read, readCount] = await Promise.all([
    prisma.contactMessage.findMany({ where: { creatorId, readAt: null }, orderBy: { createdAt: "desc" }, select: SELECT }),
    prisma.contactMessage.findMany({ where: { creatorId, NOT: { readAt: null } }, orderBy: { createdAt: "desc" }, take: 50, select: SELECT }),
    prisma.contactMessage.count({ where: { creatorId, NOT: { readAt: null } } }),
  ]);
  return (
    <section id="mensajes" className="mt-10 scroll-mt-24" aria-labelledby="mensajes-title">
      <h2 id="mensajes-title" className="mb-4 flex items-center gap-2.5 font-serif text-[1.5rem] font-semibold leading-tight">
        <span className="panel-emblem h-10 w-10">
          <Mail className="h-5 w-5" />
        </span>
        <Tr s={"Mensajes"} />
        {unread.length > 0 && <span className="rounded-full bg-[#B4473C] px-2.5 py-0.5 font-sans text-xs font-bold text-white">{unread.length}</span>}
      </h2>
      {unread.length ? (
        <ul className="card divide-y divide-line">
          {unread.map((m) => (
            <MessageRow key={m.id} m={m} back={back} />
          ))}
        </ul>
      ) : (
        <p className="card p-5 text-sm text-muted"><Tr s={"No hay mensajes nuevos. Cuando alguien te escriba desde tu web (los botones «Escríbeme»), te llegará un email y saldrá aquí."} /></p>
      )}
      {readCount > 0 && (
        <details className="group mt-3">
          <summary className="cursor-pointer select-none text-sm text-muted hover:text-ink">
            <Tr s={"Leídos"} />{" "}({readCount})
          </summary>
          <ul className="card mt-2 divide-y divide-line">
            {read.map((m) => (
              <MessageRow key={m.id} m={m} back={back} />
            ))}
          </ul>
          {readCount > read.length && <p className="mt-2 text-xs text-muted"><Tr s={"Se ven los 50 últimos."} /></p>}
        </details>
      )}
    </section>
  );
}
