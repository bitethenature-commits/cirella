import "server-only";
import { EDITABLE_EMAILS, type AutomationTrigger } from "../automation-catalog";
import type { EmailDesign, EmailStyle } from "../email-blocks";
import { appUrl } from "../env";
import { formatDate, formatSessionDate } from "../tz";
import { renderDesignHtml, renderSubject } from "./blocks-html";
import { areaLinkFooter, esc, fillAreaLink, SITE_NAME_TOKEN } from "./templates";
import { markIntro } from "./html";
import { withMailTheme } from "./mail-theme";
import * as T from "./templates";
import * as NT from "./newsletter-templates";
import * as BT from "./booking-templates";
import { receivedEmailHtml } from "../requests";

/**
 * Vista previa de un email automático con datos de ejemplo (Laura, su primer producto, una sesión la
 * semana que viene) y lo que la dueña ha escrito en el editor visual. Usa las mismas plantillas que
 * el envío: lo que se ve es lo que llegará. Con plantilla (`edit.theme`), con su marco y sus colores; `baseUrl`, la
 * dirección de la petición (para que las imágenes y las letras de la plantilla se vean también en local).
 */
export function sampleAutomaticEmail(
  trigger: AutomationTrigger,
  c: SampleCreator,
  edit: { subject: string | null; design: EmailDesign | null; theme?: EmailStyle | null },
  o: { productTitle: string; siteName: string; baseUrl?: string },
): { subject: string; html: string } | null {
  return withMailTheme(edit.theme, () => sampleMail(trigger, c, edit, o), o.baseUrl);
}

const SAMPLE_MEMBERSHIP = "Círculos de la Luna";
const SAMPLE_POST = "Meditación de luna llena";
const SAMPLE_CIRCLE = "Círculo de luna nueva en Sagitario";

type SampleCreator ={ displayName: string; username: string; timezone: string; legalName: string | null; legalAddress: string | null; legalPostalCode: string | null; legalCity: string | null; legalCountry: string; legalEmail: string | null; pagePublished: unknown; pageDraft: unknown };

function sampleMail(
  trigger: AutomationTrigger,
  c: SampleCreator,
  edit: { subject: string | null; design: EmailDesign | null; theme?: EmailStyle | null },
  o: { productTitle: string; siteName: string; baseUrl?: string },
): { subject: string; html: string } | null {
  const meta = EDITABLE_EMAILS[trigger];
  if (!meta) return null;
  const base = appUrl();
  const when = formatSessionDate(new Date(Date.now() + 7 * 86_400_000), c.timezone);
  // {fecha} es, según el email, la de la sesión, la del cambio de contraseña o el último día del acceso.
  const changedAt = formatDate(new Date(), { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }, c.timezone);
  const until = formatDate(new Date(Date.now() + 7 * 86_400_000), { day: "numeric", month: "long" }, c.timezone);
  const fecha = trigger === "PASSWORD_CHANGED" ? changedAt : trigger === "ACCESS_ENDING" ? until : when;
  // En «Publicación nueva», {producto} es la membresía y {publicacion}, lo que se ha subido.
  // En «Grabación del círculo», {producto} es el círculo.
  // Los que hablan de un acceso que se acaba o se cancela, con la membresía (las lecturas y las sesiones no dan acceso).
  const forAccess = trigger === "ACCESS_ENDING" || trigger === "ACCESS_ENDED" || trigger === "CANCEL_CONFIRMED";
  const producto = trigger === "MEMBER_POST" || forAccess ? SAMPLE_MEMBERSHIP : trigger === "CIRCLE_RECORDING" ? SAMPLE_CIRCLE : o.productTitle;
  const vars = { nombre: "Laura", mi_nombre: c.displayName, producto, fecha, luna: "Luna llena en Tauro", publicacion: SAMPLE_POST, signo: "Sagitario", quien: "Marta" };
  const design = edit.design && edit.theme ? { ...edit.design, style: edit.theme } : edit.design;
  const introHtml = design?.blocks.length ? markIntro(renderDesignHtml(design, { baseUrl: o.baseUrl ?? base, vars })) : null;
  const url = `${base}/area`;
  let mail: { subject: string; html: string };
  switch (trigger) {
    case "PURCHASE_RECEIPT":
      mail = T.purchaseReceiptEmail({ name: "Laura", creatorName: c.displayName, productTitle: o.productTitle, amount: "45,00 €", orderId: "cmpedidodeejemplo0001", accountUrl: url, introHtml });
      break;
    case "ACCESS_GRANTED":
      mail = T.accessGrantedEmail({ name: "Laura", creatorName: c.displayName, productTitle: o.productTitle, productType: "DIGITAL", url, introHtml });
      break;
    case "CANCEL_CONFIRMED":
      mail = T.cancelConfirmedEmail({ creatorName: c.displayName, productTitle: producto, receivedAt: "3 de diciembre de 2026, 10:24", until: "15 de diciembre de 2026", url });
      break;
    case "BOOKING_CONFIRMED":
      mail = T.bookingConfirmedEmail({ creatorName: c.displayName, productTitle: o.productTitle, when, url, meetingUrl: "https://zoom.us/j/123456789", meetingLabel: "Enlace de Zoom", reminderMinutes: 1440, introHtml });
      break;
    case "SESSION_REMINDER":
    case "SESSION_REMINDER_SOON":
      mail = T.sessionReminderEmail({ creatorName: c.displayName, productTitle: o.productTitle, when, url, meetingUrl: "https://zoom.us/j/123456789", meetingLabel: "Enlace de Zoom", introHtml });
      break;
    case "ABANDONED_CHECKOUT":
      mail = T.abandonedCheckoutEmail({ creatorName: c.displayName, productTitle: o.productTitle, url, optOutUrl: `${base}/unsubscribe/reminders`, introHtml });
      break;
    case "REQUEST_RECEIVED":
      mail = { subject: `He recibido tu mensaje ✦ ${o.productTitle}`, html: receivedEmailHtml({ brand: c.displayName, buyer: "Laura", productTitle: o.productTitle, when, price: null, message: "Hola, me encantaría reservar contigo. ¡Gracias!", introHtml }) };
      break;
    case "MOON_CIRCLE_REMINDER":
      mail = T.moonCircleReminderEmail({ creatorName: c.displayName, productTitle: o.productTitle, when, url, sky: { glyph: "♉", title: "Luna llena en Tauro", phrase: "Lo que cuidas con paciencia florece." }, meetingUrl: "https://zoom.us/j/123456789", meetingLabel: "Enlace de Zoom", introHtml });
      break;
    case "ACCOUNT_WELCOME":
      mail = T.accountWelcomeEmail({ name: "Laura", creatorName: c.displayName, url, introHtml });
      break;
    case "NEWSLETTER_WELCOME":
      mail = NT.newsletterWelcomeEmail({ creatorName: c.displayName, name: "Laura", url: `${base}/`, unsubscribeUrl: `${base}/unsubscribe/newsletter`, introHtml });
      break;
    case "NEWSLETTER_GOODBYE":
      mail = NT.newsletterGoodbyeEmail({ creatorName: c.displayName, name: "Laura", url: `${base}/`, introHtml });
      break;
    case "MISS_YOU":
      mail = T.missYouEmail({ name: "Laura", creatorName: c.displayName, url, items: [o.productTitle], introHtml });
      break;
    case "PASSWORD_CHANGED":
      mail = T.passwordChangedEmail({ created: false, when: changedAt, creatorName: c.displayName, loginUrl: `${base}/login`, introHtml });
      break;
    case "PASSWORD_RESET":
      mail = T.magicLinkEmail({ url: `${base}/auth/magic`, creatorName: c.displayName, purpose: "RESET_PASSWORD", introHtml });
      break;
    case "MEMBER_POST":
      mail = T.memberPostEmail({
        creatorName: c.displayName,
        membershipTitle: SAMPLE_MEMBERSHIP,
        postTitle: SAMPLE_POST,
        kindLabel: "Vídeo",
        excerpt: "Hoy te comparto la meditación de esta luna, para hacerla cuando quieras. Busca un rincón tranquilo y déjate llevar…",
        url,
        optOutUrl: `${base}/area`,
        introHtml,
      });
      break;
    case "ACCESS_ENDING":
      mail = T.accessEndingEmail({ creatorName: c.displayName, productTitle: producto, until, cta: { label: "Ver cómo seguir", url: `${base}/` }, introHtml });
      break;
    case "NEWSLETTER_CONFIRM":
      mail = NT.newsletterConfirmEmail({ creatorName: c.displayName, url: `${base}/`, name: "Laura", introHtml });
      break;
    case "MEETING_LINK_CHANGED":
      mail = BT.meetingLinkChangedEmail({ creatorName: c.displayName, productTitle: o.productTitle, when, meetingUrl: "https://zoom.us/j/123456789", meetingLabel: "Enlace de Zoom", url, introHtml });
      break;
    case "CIRCLE_RECORDING":
      mail = T.circleRecordingEmail({ creatorName: c.displayName, name: "Laura", title: SAMPLE_CIRCLE, video: true, audio: false, pdf: true, url: `${base}/area/sessions/past`, introHtml });
      break;
    case "COMMENT_REPLY":
      mail = T.commentReplyEmail({ creatorName: c.displayName, replierName: "Marta", membershipTitle: SAMPLE_MEMBERSHIP, postTitle: SAMPLE_POST, excerpt: "¡Qué bonito lo que cuentas! A mí también me pasó en la última luna llena.", url, optOutUrl: `${base}/area`, introHtml });
      break;
    case "COMMENT_LIKE":
      mail = T.commentLikedEmail({ creatorName: c.displayName, likerName: "Marta", placeTitle: SAMPLE_POST, groupTitle: SAMPLE_MEMBERSHIP, excerpt: "Hoy he sentido muchísima calma con la meditación. Gracias por compartirla.", url, optOutUrl: `${base}/area`, introHtml });
      break;
    case "BIRTHDAY":
      mail = T.birthdayEmail({ name: "Laura", creatorName: c.displayName, sign: { glyph: "♐", name: "Sagitario", phrase: "Que este año te traiga horizontes nuevos y muchas ganas de aprender." }, url, unsubscribeUrl: `${base}/unsubscribe/newsletter`, introHtml });
      break;
    case "ACCESS_ENDED":
      mail = T.accessEndedEmail({ creatorName: c.displayName, productTitle: producto, cta: { label: "Ver cómo seguir", url: `${base}/` }, introHtml });
      break;
    default:
      return null;
  }
  const subject = edit.subject ? renderSubject(edit.subject, vars) || mail.subject : mail.subject;
  return {
    subject: subject.replaceAll(SITE_NAME_TOKEN, o.siteName),
    html: fillAreaLink(mail.html.replaceAll(SITE_NAME_TOKEN, esc(o.siteName)), (colors) => areaLinkFooter(base, "es", colors)),
  };
}
