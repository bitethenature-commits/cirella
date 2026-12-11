/**
 * Catálogo de automatizaciones (sin dependencias de servidor: lo usan el panel, lib/automations.ts y
 * las pruebas unitarias).
 */
import type { EmailDesign, EmailVars } from "./email-blocks";
import { isPersonalMode } from "./site-mode";

export const AUTOMATIONS = {
  // Su cuenta del área (solo la web personal): la bienvenida y los dos de la contraseña.
  // `description`: cuándo sale; `skip`: cuándo no (se enseñan en su tarjeta, en Automatizaciones).
  ACCOUNT_WELCOME: { label: "Bienvenida a su área", description: "Cuando crea su cuenta en tu web y confirma su email. Le llega al momento, con el botón para entrar a su área.", skip: "No sale si ya tenía cuenta: le llega una sola vez.", audience: "Clienta", essential: false, defaultDelay: 0, defaultEnabled: true, personalOnly: true },
  PASSWORD_CHANGED: { label: "Email o contraseña cambiados", description: "Cuando se pone o cambia la contraseña, o cambia el email de su cuenta: un aviso por si no ha sido ella. Al email nuevo le llega además el enlace para confirmarlo.", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  PASSWORD_RESET: { label: "Recuperar la contraseña", description: "Cuando pulsa «¿Has olvidado tu contraseña?» al entrar y escribe su email. Le llega un enlace para poner una nueva (sirve 1 hora y una sola vez).", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  PURCHASE_RECEIPT: { label: "Email de compra", description: "Recibo y acceso al contenido para quien compra", audience: "Clienta", essential: true, defaultDelay: 0, paidOnly: true },
  BOOKING_CONFIRMED: { label: "Confirmación de reserva", description: "Fecha, hora y enlace de la sesión", audience: "Clienta", essential: true, defaultDelay: 0, platformOnly: true },
  NEW_SUBSCRIPTION: { label: "Aviso de nueva suscripción", description: "Te avisamos cuando alguien se une a tu membresía", audience: "Tú", essential: true, defaultDelay: 0, paidOnly: true },
  SUBSCRIPTION_CANCELED: { label: "Aviso de cancelación", description: "Te avisamos cuando alguien cancela su membresía", audience: "Tú", essential: true, defaultDelay: 0, paidOnly: true },
  CANCEL_CONFIRMED: { label: "Cancelación confirmada", description: "Cuando cancela su membresía le llega al momento la confirmación, con la fecha y la hora, y hasta cuándo sigue entrando", audience: "Clienta", essential: true, defaultDelay: 0, paidOnly: true },
  SESSION_REMINDER: { label: "Recordatorio de sesión", description: "Se envía antes de cada sesión (minutos de antelación)", audience: "Clienta", essential: false, defaultDelay: 1440, platformOnly: true },
  ABANDONED_CHECKOUT: { label: "Recuperación de compra abandonada", description: "Si alguien empieza a pagar y no termina", audience: "Clienta", essential: false, defaultDelay: 60, paidOnly: true },
  // Calendario propio: activadas por defecto solo en la web personal (en la plataforma, como siempre).
  BOOKING_OWNER_NOTICE: { label: "Aviso de reservas", description: "Te avisamos de cada reserva, cambio de fecha, cancelación y datos nuevos de tus clientas", audience: "Tú", essential: false, defaultDelay: 0, defaultEnabled: "personal" },
  SESSION_REMINDER_SOON: { label: "Segundo recordatorio", description: "Poco antes de la sesión, con el enlace de Zoom (minutos de antelación)", audience: "Clienta", essential: false, defaultDelay: 60, defaultEnabled: "personal", platformOnly: true },
  // Comunidad y fin de acceso. El fin de acceso son dos: el aviso 7 días antes y el del día que termina.
  ACCESS_ENDING: { label: "Tu acceso termina pronto", description: "7 días antes de que termine un acceso que diste con fecha de fin: hasta qué día puede entrar y cómo seguir. Si es una membresía, le pide renovarla.", skip: "No sale si el acceso no tiene fecha de fin o duraba menos de 14 días.", audience: "Clienta", essential: false, defaultDelay: 0 },
  ACCESS_ENDED: { label: "Tu acceso ha terminado", description: "El día que termina un acceso con fecha de fin, o cuando se cierra una membresía de pago: le dice que ha terminado y cómo volver.", skip: "No sale si el acceso no tiene fecha de fin.", audience: "Clienta", essential: false, defaultDelay: 0 },
  MEMBER_ENDED: { label: "Aviso de fin de acceso", description: "Te avisamos cuando termina el acceso con fecha de alguien, por si quieres ampliarlo", audience: "Tú", essential: false, defaultDelay: 0 },
  MEMBER_POST: { label: "Publicación nueva", description: "Cuando subes algo a una membresía o a tus Círculos de la Luna (texto, foto, vídeo, audio, ceremonia…) con «Avisar por email» marcado: les llega a todas las que tienen acceso.", skip: "No sale si en esa publicación no marcas «Avisar por email», ni a quien se ha dado de baja de estos avisos.", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  NEW_COMMENT: { label: "Comentarios nuevos", description: "Te avisamos cuando alguien comenta en tu comunidad", audience: "Tú", essential: false, defaultDelay: 0 },
  ACCESS_GRANTED: { label: "Ya tienes acceso", description: "Cuando confirmas su solicitud o le das acceso tú: le llega al momento con el botón para entrar a lo que pidió (un curso, una lectura, la membresía, los círculos…).", audience: "Clienta", essential: true, defaultDelay: 0 },
  // La newsletter (solo la web personal): al confirmar el alta y al darse de baja ella misma.
  NEWSLETTER_WELCOME: { label: "Alta en la newsletter", description: "Cuando confirma que quiere recibir tu newsletter (desde el formulario de tu web, un regalo, al pedir algo, al crear su cuenta o desde su perfil): le llega al momento la bienvenida.", skip: "No sale si la apuntas tú a mano o la importas en una lista.", audience: "Suscriptora", essential: false, defaultDelay: 0, defaultEnabled: true, personalOnly: true },
  NEWSLETTER_GOODBYE: { label: "Baja de la newsletter", description: "Cuando se da de baja ella misma, desde el enlace de un email o desde su perfil: le confirma que ya no recibirá más, con un botón para volver a apuntarse.", skip: "No sale si la das de baja tú, si su correo rebota o si marca tu email como spam.", audience: "Suscriptora", essential: false, defaultDelay: 0, defaultEnabled: true, personalOnly: true },
  // La solicitud recibida, el círculo de la luna y «te echo de menos».
  REQUEST_RECEIVED: { label: "Solicitud recibida", description: "Cuando te pide algo desde tu web (una lectura, una sesión, un círculo…): le llega al momento «He recibido tu mensaje», con lo que pidió.", audience: "Clienta", essential: false, defaultDelay: 0, defaultEnabled: true, personalOnly: true },
  MOON_CIRCLE_REMINDER: { label: "Antes del círculo de la luna", description: "Unas horas antes de cada círculo de la luna (tú eliges cuántas): a todas las que tienen tus Círculos de la Luna y a quien pidió ese círculo. Con la luna, su signo, la hora y el enlace de la videollamada.", skip: "No sale si el círculo no está publicado o no tiene fecha, ni a quien ya lo ha recibido.", audience: "Clienta", essential: false, defaultDelay: 1440, defaultEnabled: "personal" },
  MISS_YOU: { label: "Te echo de menos", description: "Cuando lleva los días que eliges sin entrar en su área y sigue teniendo algo dentro: un email cariñoso para volver.", skip: "No sale si ya no tiene ningún acceso, ni dos veces en la misma ausencia.", audience: "Clienta", essential: false, defaultDelay: 30 * 1440, defaultEnabled: false },
  // Los que ya salían solos sin estar aquí (web personal: su texto, su asunto y su plantilla; en la plataforma, como siempre).
  NEWSLETTER_CONFIRM: { label: "Confirmar la newsletter", description: "Cuando escribe su email en el formulario de tu web sin haber entrado en su área: le pide que confirme con un botón que el email es suyo. Hasta que lo pulsa, no está apuntada.", skip: "No sale si ya ha entrado en su área o se apunta al pedir algo: su email ya está demostrado.", audience: "Suscriptora", essential: true, defaultDelay: 0, personalOnly: true },
  MEETING_LINK_CHANGED: { label: "Enlace de la videollamada", description: "Cuando pones o cambias el enlace de Zoom de una sesión que ya tiene fecha: le llega el enlace nuevo. En una reserva, si marcas «Avisar por email»; en la sesión, a todas las que la tienen reservada.", skip: "No sale si la sesión ya ha pasado.", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  CIRCLE_RECORDING: { label: "Grabación del círculo", description: "Cuando pulsas «Avisar» en un círculo de la luna, a las que marcas: ya tienen en su área la grabación, el audio o el workbook.", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  COMMENT_REPLY: { label: "Respuesta a su comentario", description: "Cuando alguien (tú u otra alumna) responde a un comentario suyo en una publicación, un círculo o una lección.", skip: "No sale si se responde a sí misma, ni a quien se ha dado de baja de estos avisos.", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  COMMENT_LIKE: { label: "Le gusta su comentario", description: "Cuando a alguien (a ti o a otra alumna) le gusta un comentario suyo en una publicación, un círculo o una lección.", skip: "No sale si se da «me gusta» a sí misma, ni a quien se ha dado de baja de estos avisos.", audience: "Clienta", essential: true, defaultDelay: 0, personalOnly: true },
  // Su cumpleaños: con la fecha que guardó como suya en «Mi energía» y solo si recibe la newsletter (es publicidad).
  BIRTHDAY: { label: "Feliz cumpleaños", description: "El día de su cumpleaños, a las 9:00 de tu hora: una felicitación con su signo solar. Usa la fecha que ella guardó como suya en «Mi energía».", skip: "No sale si no recibe tu newsletter o no ha guardado su fecha. Una vez al año.", audience: "Suscriptora", essential: false, defaultDelay: 0, defaultEnabled: true, personalOnly: true },
} as const;

export type AutomationTrigger = keyof typeof AUTOMATIONS;

/** El «cuándo» de cada automatización en el panel: texto antes y después, unidad (minutos) y límites. */
export const DELAY_FIELDS: Partial<Record<AutomationTrigger, { before: string; after: string; unit: number; min: number; max: number }>> = {
  ABANDONED_CHECKOUT: { before: "Esperar", after: "minutos", unit: 1, min: 0, max: 7 * 1440 },
  SESSION_REMINDER: { before: "Enviar", after: "horas antes", unit: 60, min: 1, max: 14 * 24 },
  SESSION_REMINDER_SOON: { before: "Enviar", after: "minutos antes", unit: 1, min: 5, max: 1440 },
  MOON_CIRCLE_REMINDER: { before: "Enviar", after: "horas antes", unit: 60, min: 1, max: 7 * 24 },
  MISS_YOU: { before: "Tras", after: "días sin entrar", unit: 1440, min: 7, max: 180 },
};

/**
 * Las que se enseñan en el panel: las de la web personal, solo en ella; las de cobrar en la web (recibo, avisos de
 * suscripción, compra abandonada), solo si se cobra en la web (`sells`). Si no, nunca salen y no se enseñan.
 * Las de las sesiones (confirmación y recordatorios, `platformOnly`), solo en la plataforma: en la web personal las
 * sesiones se hablan con ella fuera, y no salen nunca.
 */
export function visibleAutomations(personal: boolean, sells = true): AutomationTrigger[] {
  return (Object.keys(AUTOMATIONS) as AutomationTrigger[]).filter((t) => {
    const meta = AUTOMATIONS[t] as { personalOnly?: boolean; paidOnly?: boolean; platformOnly?: boolean };
    return (personal || !meta.personalOnly) && (!personal || !meta.platformOnly) && (sells || !meta.paidOnly);
  });
}

/** ¿Está activada si la creadora no la ha tocado? Las del calendario propio, solo en la web personal. */
export function automationDefaultOn(t: AutomationTrigger): boolean {
  const meta = AUTOMATIONS[t] as { defaultEnabled?: boolean | "personal" };
  if (meta.defaultEnabled === "personal") return isPersonalMode();
  return meta.defaultEnabled ?? true;
}

/**
 * Emails automáticos que se editan con el editor visual (lib/email-blocks.ts): asunto y texto, con
 * variables y vista previa. «body»: el texto es el email entero (salvo el botón final); «intro»: va en
 * lugar del saludo y la parte fija (datos de la compra o la sesión, botón de acceso, enlaces legales)
 * sale siempre. `original` es el email de siempre escrito con bloques: el punto de partida del editor.
 */
export type EditableEmail = {
  mode: "body" | "intro";
  vars: (keyof EmailVars)[];
  subject: string;
  fixed: string;
  original: () => EmailDesign;
};

const text = (id: string, body: string) => ({ id, t: "text" as const, body });
const title = (id: string, t: string) => ({ id, t: "title" as const, text: t, align: "left" as const });

export const EDITABLE_EMAILS: Partial<Record<AutomationTrigger, EditableEmail>> = {
  PURCHASE_RECEIPT: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto"],
    subject: "Compra confirmada: {producto}",
    fixed: "Debajo van solos el resumen de la compra (producto, total, pedido y quién vende), el botón de acceso y las condiciones aceptadas.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}, gracias por tu compra.")] }),
  },
  ACCESS_GRANTED: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto"],
    subject: "Ya tienes acceso a «{producto}»",
    fixed: "Debajo van solos el botón de acceso, la fecha de fin (si la tiene), tus instrucciones y, si lo pidió, el enlace para confirmar la newsletter.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}, ya puedes entrar en **{producto}**.")] }),
  },
  BOOKING_CONFIRMED: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha"],
    subject: "Reserva confirmada · {fecha}",
    fixed: "Debajo van solos la sesión con su fecha y hora, el enlace de la videollamada, «Añadir a mi calendario» y el botón «Ver detalles».",
    original: () => ({ v: 1, blocks: [] }),
  },
  SESSION_REMINDER: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha"],
    subject: "Recordatorio: tu sesión {fecha}",
    fixed: "Debajo van solos la sesión con su fecha y hora, el enlace de la videollamada y el botón «Ver detalles».",
    original: () => ({ v: 1, blocks: [] }),
  },
  SESSION_REMINDER_SOON: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha"],
    subject: "Recordatorio: tu sesión {fecha}",
    fixed: "Debajo van solos la sesión con su fecha y hora, el enlace de la videollamada y el botón «Ver detalles».",
    original: () => ({ v: 1, blocks: [] }),
  },
  ABANDONED_CHECKOUT: {
    mode: "body",
    vars: ["mi_nombre", "producto"],
    subject: "¿Te quedaste a medias con «{producto}»?",
    fixed: "El botón «Completar mi compra» y el enlace para darse de baja de estos recordatorios se añaden solos.",
    original: () => ({ v: 1, blocks: [title("titulo", "Lo guardamos para ti"), text("texto", "Vimos que empezaste a comprar {producto} pero no terminaste. Si tuviste alguna duda, responde a este email.")] }),
  },
  REQUEST_RECEIVED: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha"],
    subject: "He recibido tu mensaje ✦ {producto}",
    fixed: "Debajo van solos lo que pidió, su hora guardada (si es una sesión), su mensaje, los tres pasos y tu firma.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}, gracias por escribirme. Me ha llegado tu mensaje sobre **{producto}** y te responderé muy pronto desde este mismo correo.")] }),
  },
  MOON_CIRCLE_REMINDER: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha", "luna"],
    subject: "Mañana nos vemos bajo la {luna} ✦",
    fixed: "Debajo van solos la luna con su signo y su frase, el día y la hora, el enlace de la videollamada y el botón «Ver detalles».",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}. Te espero en **{producto}**. Busca un rincón tranquilo, una vela y algo para escribir: el resto lo hacemos juntas.")] }),
  },
  ACCOUNT_WELCOME: {
    mode: "body",
    vars: ["nombre", "mi_nombre"],
    subject: "Bienvenida a tu área ✦",
    fixed: "El botón «Entrar a mi área» se añade solo.",
    original: () => ({
      v: 1,
      blocks: [
        title("titulo", "Hola, {nombre}"),
        text("texto", "Ya tienes tu área. Desde ella entras a todo lo tuyo: lo que pidas, tus círculos y lo que vaya compartiendo contigo.\n\nPara entrar solo necesitas este email: te mando un enlace y listo. Si lo prefieres, en tu área puedes ponerte una contraseña.\n\nCon cariño,\n{mi_nombre}"),
      ],
    }),
  },
  NEWSLETTER_WELCOME: {
    mode: "body",
    vars: ["nombre", "mi_nombre"],
    subject: "Ya recibes mi newsletter ✦",
    fixed: "Debajo van solos el botón «Visitar la web» y el enlace para darse de baja.",
    original: () => ({
      v: 1,
      blocks: [
        title("titulo", "Hola, {nombre}"),
        text("texto", "¡Gracias por apuntarte! Desde ahora te llegarán mis novedades, lo que vaya preparando y lo que quiera compartir contigo.\n\nCon cariño,\n{mi_nombre}"),
      ],
    }),
  },
  NEWSLETTER_GOODBYE: {
    mode: "body",
    vars: ["nombre", "mi_nombre"],
    subject: "Te has dado de baja de mi newsletter",
    fixed: "El botón «Volver a apuntarme» se añade solo.",
    original: () => ({
      v: 1,
      blocks: [
        title("titulo", "Hasta pronto, {nombre}"),
        text("texto", "Ya no te llegará mi newsletter. Gracias por el tiempo que la has leído.\n\nSi ha sido un error o cambias de idea, puedes volver a apuntarte desde mi web cuando quieras."),
      ],
    }),
  },
  MISS_YOU: {
    mode: "body",
    vars: ["nombre", "mi_nombre"],
    subject: "Te echo de menos, {nombre} ✦",
    fixed: "El botón «Volver a mi área» se añade solo.",
    original: () => ({
      v: 1,
      blocks: [
        title("titulo", "Hola, {nombre}"),
        text("texto", "Hace tiempo que no pasas por tu área y quería escribirte. Todo lo tuyo sigue ahí, esperándote a tu ritmo.\n\nSi necesitas algo o te has quedado con alguna duda, respóndeme a este email.\n\nCon cariño,\n{mi_nombre}"),
      ],
    }),
  },
  PASSWORD_CHANGED: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "fecha"],
    subject: "Tu contraseña ha cambiado",
    fixed: "Debajo van solos qué ha cambiado y cuándo, qué hacer si no ha sido ella y el botón «Entrar con un enlace». Tu texto sale también arriba en los avisos de cambio de email; el asunto, solo en el de la contraseña.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}.")] }),
  },
  PASSWORD_RESET: {
    mode: "intro",
    vars: ["nombre", "mi_nombre"],
    subject: "Cambia tu contraseña",
    fixed: "Debajo van solos cómo cambiarla, que el enlace sirve 1 hora, qué hacer si no lo ha pedido ella y el botón «Poner una contraseña nueva».",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}.")] }),
  },
  MEMBER_POST: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "publicacion"],
    subject: "{publicacion} · {producto}",
    fixed: "Debajo van solos la publicación (su título, el principio del texto y lo que lleva), el botón «Leer la publicación» y el enlace para dejar de recibir estos avisos. {producto} es la membresía o tus Círculos de la Luna.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}. Acabo de subir algo nuevo para ti.")] }),
  },
  ACCESS_ENDING: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha"],
    subject: "Tu acceso a «{producto}» termina el {fecha}",
    fixed: "Debajo van solos hasta qué día puede entrar y cómo seguir (el botón para volver a pedirlo o, si es una membresía, cómo renovarla). {fecha} es su último día.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}.")] }),
  },
  ACCESS_ENDED: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto"],
    subject: "Tu acceso a «{producto}» ha terminado",
    fixed: "Debajo van solos que su acceso ha terminado y cómo volver (el botón para pedirlo otra vez o que te responda).",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}.")] }),
  },
  NEWSLETTER_CONFIRM: {
    mode: "intro",
    vars: ["nombre", "mi_nombre"],
    subject: "Confirma que quieres recibir mi newsletter",
    fixed: "Debajo van solos que confirme que el email es suyo, el botón «Sí, quiero recibirla» y qué hacer si no lo ha pedido ella. Sin ese botón no se puede apuntar: no se quita.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}. ¡Qué alegría que quieras recibir mis cartas!")] }),
  },
  MEETING_LINK_CHANGED: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto", "fecha"],
    subject: "Nuevo enlace para tu sesión · {fecha}",
    fixed: "Debajo van solos la sesión con su fecha y hora, el enlace nuevo de la videollamada y el botón «Ver mi sesión».",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}. Te paso el enlace nuevo para nuestra sesión.")] }),
  },
  CIRCLE_RECORDING: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "producto"],
    subject: "Ya tienes la grabación de «{producto}»",
    fixed: "Debajo van solos qué tiene ya en su área (la grabación, el audio o el workbook), dónde encontrarlo y el botón para verlo. {producto} es el círculo. Si cambias el asunto, sale igual con vídeo, con audio o solo con el PDF.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}. Gracias por estar en el círculo.")] }),
  },
  COMMENT_REPLY: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "quien", "publicacion"],
    subject: "{quien} ha respondido a tu comentario",
    fixed: "Debajo van solos dónde fue (la publicación o la lección), la respuesta, el botón «Ver la conversación» y el enlace para dejar de recibir estos avisos. {quien} es quien ha respondido.",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}.")] }),
  },
  COMMENT_LIKE: {
    mode: "intro",
    vars: ["nombre", "mi_nombre", "quien", "publicacion"],
    subject: "A {quien} le ha gustado tu comentario",
    fixed: "Debajo van solos a quién le ha gustado, dónde, su comentario, el botón «Ver la conversación» y el enlace para dejar de recibir estos avisos. {quien} es quien ha dado el «me gusta».",
    original: () => ({ v: 1, blocks: [text("texto", "Hola, {nombre}.")] }),
  },
  BIRTHDAY: {
    mode: "body",
    vars: ["nombre", "mi_nombre", "signo"],
    subject: "Feliz cumpleaños, {nombre} ✦",
    fixed: "Debajo van solos su signo solar con su frase, el botón «Entrar a mi área» y el enlace para darse de baja de la newsletter.",
    original: () => ({
      v: 1,
      blocks: [
        title("titulo", "Feliz cumpleaños, {nombre}"),
        text("texto", "Hoy el Sol vuelve al lugar exacto en el que estaba cuando naciste: empieza tu nuevo año. Te deseo un ciclo lleno de luz, de calma y de todo lo que tu corazón está pidiendo.\n\nCon cariño,\n{mi_nombre}"),
      ],
    }),
  },
};
