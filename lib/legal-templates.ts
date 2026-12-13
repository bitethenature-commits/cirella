/**
 * Plantillas de los textos legales de cada creadora: condiciones de venta, cambios y reembolsos
 * (con el formulario de desistimiento) y privacidad. Funciones puras.
 *
 * Formato: texto plano donde «## » abre un apartado, «• » una viñeta y una línea en blanco separa
 * párrafos (lo pinta components/legal-text.tsx). Los textos NO incluyen la identidad de la
 * vendedora (se remiten al aviso legal), así un texto editado nunca se queda desactualizado;
 * la línea «Responsable» de la privacidad se pinta al mostrarla (privacyResponsibleLine).
 *
 * BORRADORES: deben revisarse con una asesoría de consumo y protección de datos antes de lanzar
 * (el panel lo dice en Ajustes › Datos legales). Si cambias el contenido, sube LEGAL_TEMPLATE_VERSION
 * (lib/legal.ts). Las reglas del desistimiento que describen están en lib/withdrawal.ts y lib/legal.ts.
 */
import { formatLegalAddress, SESSION_CHANGE_NOTICE_HOURS, type LegalIdentity } from "./legal";

export type CreatorLegalDocs = { terms: string; refunds: string; privacy: string };

/** Modelo de formulario de desistimiento (TRLGDCU, anexo B). */
export const WITHDRAWAL_FORM_TEXT = `A la atención de: {titular}

Por la presente le comunico que desisto de mi contrato de venta del siguiente bien / prestación del siguiente servicio:
[producto]

Pedido el / recibido el: [fecha]
Nombre de la consumidora: [nombre]
Domicilio de la consumidora: [dirección]
Firma de la consumidora (solo si este formulario se presenta en papel)
Fecha: [fecha]`;

export function renderCreatorLegalTemplates(i: {
  identity: LegalIdentity;
  displayName: string;
  platformName: string;
  changeNoticeHours: number;
}): CreatorLegalDocs {
  const { displayName, platformName, changeNoticeHours } = i;

  const terms = `## 1. Quién vende
Estas condiciones regulan las compras en la página de ${displayName}. La vendedora es la titular identificada en el aviso legal. ${platformName} solo presta la tecnología de la página y de los pagos; no es parte del contrato.

## 2. Productos y precios
Cada ficha describe qué incluye el producto. Los precios se muestran en euros y son el precio final.

## 3. Cómo se compra
El contrato se perfecciona cuando se confirma el pago. Recibirás por email la confirmación con estas condiciones.

## 4. Pago
Tarjeta, Apple Pay o Google Pay a través de una pasarela segura. Ni la vendedora ni ${platformName} guardan los datos de tu tarjeta.

## 5. Entrega
• Productos digitales: acceso inmediato en tu área de cliente.
• Productos que la vendedora prepara para ti: se empiezan a preparar en cuanto pagas y te llegan en el plazo y por el medio indicados en la ficha.
• Cursos: acceso de por vida mientras el curso exista.
• Sesiones: por videollamada en la fecha reservada, siempre a partir del día 15 desde la compra.
• Talleres: por videollamada en la fecha fija indicada en la ficha. Al tener una fecha de realización determinada, no admiten desistimiento (ver «Cambios y reembolsos»).
• Membresías: empiezas en cuanto pagas, se renuevan automáticamente y puedes cancelarlas desde tu cuenta; mantienes el acceso hasta el final del periodo pagado. Si desistes en los 14 días siguientes al primer pago, te devolvemos la parte proporcional de los días que no hayas disfrutado.

## 6. Desistimiento, cambios y reembolsos
Consulta la sección «Cambios y reembolsos».

## 7. Atención y reclamaciones
Escribe al email del aviso legal. Responderemos en un máximo de 30 días.

## 8. Ley aplicable
Ley española. Si eres consumidora, puedes acudir a los tribunales de tu domicilio.`;

  const refunds = `## Tu derecho de desistimiento
Tienes 14 días naturales para desistir sin dar explicaciones. El día de la compra no cuenta: el plazo empieza al día siguiente y termina a las 23:59 del día 14 (hora de la vendedora).

## Contenido digital, cursos y lo que se prepara para ti
Para comprarlos tienes que pedir el acceso inmediato (o, si la vendedora lo prepara para ti, que se empiece a preparar ya) y aceptar expresamente que con ello pierdes tu derecho de desistimiento (art. 103.m del texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios). Sin esa casilla no se puede pagar y, una vez pagados, no se puede desistir. En el email de la compra te confirmamos lo que aceptaste, con la fecha y el texto exacto.

## Sesiones en directo
Las sesiones que se pagan en esta web se reservan a partir del día 15 desde la compra: así nunca caen dentro de tus 14 días para desistir. La regla es la misma si eliges la fecha después de pagar, si la cambias o si la vendedora te propone otra (siempre contando desde el día en que pagaste). Durante esos 14 días puedes desistir desde tu área de cliente: te devolvemos el importe completo y se cancela la reserva. Las sesiones que la vendedora te da a mano (de regalo o pagadas por otra vía) no siguen esta regla.

## Talleres con fecha fija
Los talleres son actividades de esparcimiento con una fecha de realización determinada: no tienen derecho de desistimiento, queden los días que queden hasta el taller (art. 103 l) del texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios). Te lo indicamos en la ficha y en el pago, y para comprarlo marcas una casilla que lo confirma; en el email de la compra te confirmamos lo que marcaste, con la fecha y el texto exacto.

## Membresías
Al unirte pides expresamente empezar en cuanto pagas, dentro del plazo de desistimiento. Aun así, durante los 14 días siguientes al primer pago puedes desistir desde tu área de cliente: te devolvemos la parte proporcional de los días que no hayas disfrutado (importe pagado × días sin disfrutar ÷ días del periodo pagado, redondeado al céntimo hacia abajo; el día en que empezaste y el día en que desistes cuentan como disfrutados) y la membresía termina en ese momento (art. 108.3). Las renovaciones no dan un nuevo plazo de desistimiento.

## Cambios de fecha
Cambios gratis hasta ${changeNoticeHours} h antes desde tu área de cliente. Con menos antelación, escribe a la vendedora.

## Cancelar una membresía
Puedes cancelarla cuando quieras desde tu área de cliente. No se renovará y mantienes el acceso hasta el final del periodo pagado (cancelar no es desistir: no hay reembolso del periodo en curso).

## Cómo desistir
Desde tu área de cliente, escribiendo al email del aviso legal o enviando el formulario de desistimiento que encontrarás más abajo. Basta con una declaración clara de tu decisión.

## Reembolsos
Te devolvemos el dinero en un máximo de 14 días desde que nos comunicas tu decisión, por el mismo medio de pago que usaste.`;

  const privacy = `## Quién más trata tus datos
${platformName} trata tus datos por encargo de la vendedora para alojar la página, gestionar las compras y enviarte los emails. Stripe trata los datos del pago como responsable independiente.

## Qué datos
Nombre, email, compras, reservas y los mensajes que nos envíes. Si reservas una lectura, los datos de nacimiento (fecha, hora y lugar) y las respuestas que des para prepararla.

## Para qué y con qué base
• Gestionar tu compra y darte acceso: ejecución del contrato.
• Preparar tu lectura con tus datos de nacimiento y tus respuestas: ejecución del contrato.
• Cumplir las obligaciones legales: obligación legal.
• Recordarte una vez una compra que dejaste a medias: interés legítimo. Puedes oponerte en cualquier momento.
• Enviarte novedades, solo si marcas la casilla: consentimiento. Puedes retirarlo desde tu cuenta.

## Cuánto tiempo
Los datos de las compras, 6 años (obligaciones mercantiles). Los datos para la lectura, hasta que pidas que se borren (los de una compra que no se terminó, 30 días). Los de las novedades, hasta que retires tu consentimiento.

## Tus derechos
Puedes pedir el acceso, la rectificación, la supresión, la oposición, la limitación y la portabilidad de tus datos escribiendo al email del aviso legal. También puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).`;

  return { terms, refunds, privacy };
}

/** Textos vigentes: los personalizados por la creadora o, si no, la plantilla. */
export function currentLegalDocs(
  c: LegalIdentity & { displayName: string; legalTerms: string | null; legalRefunds: string | null; legalPrivacy: string | null },
  platformName: string,
  changeNoticeHours: number = SESSION_CHANGE_NOTICE_HOURS,
): CreatorLegalDocs {
  const t = renderCreatorLegalTemplates({ identity: c, displayName: c.displayName, platformName, changeNoticeHours });
  return { terms: c.legalTerms ?? t.terms, refunds: c.legalRefunds ?? t.refunds, privacy: c.legalPrivacy ?? t.privacy };
}

/**
 * Modo personal (una sola dueña, sin ventas en la web): privacidad de su página. No hay plataforma
 * de por medio ni pagos aquí; lo de pago se cobra en otras webs, que tratan esos datos por su cuenta.
 * BORRADOR igual que el resto: revisar con una asesoría de protección de datos.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function renderPersonalPrivacy(_i: { displayName: string }): string {
  return `## Qué datos tratamos
• Tu nombre y tu email, cuando creas tu cuenta, te apuntas a un contenido gratuito o la titular te da acceso a algo que compraste en otra web.
• Los contenidos a los que tienes acceso y tu progreso en los cursos.
• Lo que nos escribes con el formulario de contacto («Escríbeme») o en una solicitud: tu nombre, tu email, tu mensaje, desde qué página escribes y, en una solicitud, lo que pides y tus respuestas.
• Los comentarios y los «me gusta» que dejas en la comunidad, con tu nombre.
• Si participas en un círculo en directo por Zoom: el nombre que pones en Zoom y, si enciendes la cámara o el micrófono, tu imagen y tu voz.
• Si los guardas en «Mi energía», los datos de nacimiento (nombre, fecha, hora y lugar) tuyos y de las personas que añadas.
• Si te apuntas a las novedades, tu email y la fecha en que lo confirmaste.
• Al visitar la web, datos técnicos (dirección IP, navegador, página y hora) que el servidor registra por seguridad.

## Para qué y con qué base legal
• Darte acceso a tu cuenta y a lo que pides o compraste, y enviarte el enlace para entrar: ejecución del contrato (art. 6.1.b del RGPD).
• Responder a tus mensajes y solicitudes: medidas previas a un contrato o el contrato (art. 6.1.b del RGPD) y, si solo preguntas algo, nuestro interés legítimo en responderte (art. 6.1.f del RGPD).
• Publicar tus comentarios para las personas con el mismo acceso y cuidar que se cumplan las normas de la comunidad: el contrato (art. 6.1.b del RGPD) y nuestro interés legítimo en una comunidad segura (art. 6.1.f del RGPD).
• Calcular cartas con los datos de nacimiento que guardas en «Mi energía» y, con la fecha de los tuyos, felicitarte por email el día de tu cumpleaños si recibes las novedades: tu consentimiento (art. 6.1.a del RGPD), que das al marcar la casilla al guardarlos (si son de otra persona, confirmas que tienes su permiso). Solo los ves tú y puedes borrarlos cuando quieras; la felicitación la dejas de recibir también al darte de baja de las novedades.
• Enviarte novedades, solo si te apuntas y lo confirmas: tu consentimiento (art. 6.1.a del RGPD). Puedes retirarlo cuando quieras desde el enlace de cada email o desde tu cuenta.
• Mantener la web segura y en marcha, y contar las visitas de forma agregada y anónima, sin cookies: interés legítimo (art. 6.1.f del RGPD).
• Cumplir las obligaciones legales, por ejemplo de contabilidad: obligación legal (art. 6.1.c del RGPD).

## Una empresa con sede en EE. UU.
La titular de esta web es una empresa con sede en Estados Unidos. Como ofrece sus contenidos a personas de la Unión Europea, trata tus datos según el Reglamento General de Protección de Datos (RGPD), estés donde estés.

## Pagos fuera de esta web
Aquí no se cobra nada ni se guardan datos de tarjetas. Lo que es de pago se paga fuera de esta web, por Bizum o PayPal, como te indique la titular. Tu banco (en el caso de Bizum) y PayPal tratan tus datos de pago como responsables independientes, con su propia política de privacidad.

## Proveedores
Para alojar la web, guardar los archivos y enviar los emails se usan proveedores tecnológicos que tratan los datos solo por encargo y con las garantías del Reglamento General de Protección de Datos. Si alguno está fuera del Espacio Económico Europeo, la transferencia se hace con esas garantías (cláusulas contractuales tipo o el Marco de Privacidad de Datos UE-EE. UU.).

## Círculos en directo por Zoom y sus grabaciones
Los círculos en directo se hacen por Zoom. Zoom Video Communications, Inc. (EE. UU.) recibe tu dirección IP, los datos de tu dispositivo y el nombre que pones y, si los enciendes, tu imagen y tu voz, para hacer la videollamada. Está adherida al Marco de Privacidad de Datos UE-EE. UU. y trata los datos según su propia política de privacidad. Base: el contrato (art. 6.1.b del RGPD).
Si un círculo se graba, se avisa al empezar. Si no quieres salir en la grabación, apaga la cámara y el micrófono y, si quieres, cambia tu nombre en Zoom. Si los dejas encendidos, aceptas salir en ella (art. 6.1.a del RGPD); puedes retirar ese consentimiento escribiendo a la titular y se quita tu parte cuando sea posible. La grabación solo la ven las personas con acceso a ese círculo.

## Vídeos de YouTube y Vimeo
Cuando ves un vídeo de YouTube o de Vimeo, su reproductor (YouTube en el modo de privacidad mejorada, Vimeo sin seguimiento) recibe tu dirección IP y los datos de tu navegador y los trata según su propia política de privacidad. En la página principal, los vídeos no se cargan hasta que pulsas ▶.

## Cuánto tiempo
Mientras tengas tu cuenta o el acceso a los contenidos, o hasta que pidas que se borren tus datos. Los de las novedades, hasta que retires tu consentimiento. Los mensajes y solicitudes, mientras hagan falta para responderte o atender lo que pediste. Los comentarios, mientras exista el contenido donde los dejaste o hasta que los borres. Las grabaciones de los círculos, mientras ese círculo esté disponible. Los datos de nacimiento guardados en «Mi energía», hasta que los borres. Los registros técnicos del servidor, solo unos días. Lo que exija la ley (por ejemplo, la contabilidad), el tiempo que marque.

## ¿Tienes que darnos tus datos?
Sin tu email no podemos crear tu cuenta ni darte acceso. Todo lo demás es voluntario. No tomamos decisiones automatizadas sobre ti ni hacemos perfiles.

## Tus derechos
Puedes pedir el acceso, la rectificación, la supresión, la limitación y la portabilidad de tus datos, y oponerte a lo que se basa en el interés legítimo, escribiendo al email del aviso legal. Si diste tu consentimiento, puedes retirarlo cuando quieras; lo hecho hasta entonces sigue siendo válido.
También puedes reclamar ante una autoridad de protección de datos, sobre todo la del país donde vives o trabajas (por ejemplo, en Alemania la de tu estado federado; en Austria, la Datenschutzbehörde; en España, la AEPD).`;
}

/**
 * Modo personal sin cobros en la web: lo de pago se paga en otra web, pero lo vende la titular. Cómo se cierra el
 * contrato, las instrucciones de desistimiento al modelo de la UE (con {titular}: nombre, dirección y email, que pone la
 * página legal), salud, uso de los contenidos, comunidad (DSA), responsabilidad según el derecho alemán. Qué recibes y
 * cuándo hay reembolso (membresía mensual sin devolución, cursos y contenido digital que pierden el desistimiento al
 * empezar, lecturas y sesiones con reembolso hasta 3 días antes). Lo enseña la página legal en «Condiciones y
 * devoluciones» y lo resume la ficha junto al botón de compra (externalPolicyLine en lib/legal.ts).
 * BORRADOR: revisar con una asesoría de consumo antes de publicarlo (sobre todo el alemán).
 */
export const PERSONAL_TERMS_TEXT = `## Quién vende y cómo se paga
Los productos de pago los vende la titular indicada en el aviso legal. Se pagan fuera de esta web, por Bizum o PayPal, como te indique la titular. Aquí se explica qué recibes, cómo se cierra el contrato y cuándo puedes cancelar, desistir o recibir un reembolso.

## Para quién es
Para comprar tienes que tener al menos 18 años. Estas condiciones son para quien compra como consumidora, es decir, para uso personal y no para su trabajo o su empresa.

## Cómo se cierra el contrato
• En la ficha de un producto envías una solicitud o escribes a la titular. Eso todavía no es una compra: es tu petición.
• Antes de enviar una solicitud puedes revisar y corregir todo lo que has escrito.
• La titular te responde por email con lo que incluye, el precio y cómo pagar. El contrato se cierra cuando pagas lo que te indica. Después te confirma por email tu acceso o tu plaza.
• El contrato se puede cerrar en alemán, español o inglés.
• Estas condiciones las puedes ver, guardar e imprimir siempre en esta página. La versión que aceptas al enviar una solicitud queda guardada y te la podemos enviar si la pides.

## Precios
Los precios que se indican son precios finales, en euros.

## Membresía
• Se paga por meses: cada pago te da 30 días de acceso y se renueva sola hasta que la canceles.
• Empiezas en cuanto pagas. Al unirte pides empezar ya y confirmas que así pierdes tu derecho de desistimiento. Por eso los pagos ya hechos no se devuelven.
• Puedes cancelarla cuando quieras: no se vuelve a cobrar y mantienes el acceso hasta el final de los 30 días ya pagados. Para cancelarla, usa el botón «Cancelar membresía» del pie de la web, hazlo desde tu cuenta o escribe al email del aviso legal.

## Cursos y contenido digital
• Tienes acceso en cuanto pagas.
• Al comprar pides el acceso inmediato y confirmas que así pierdes tu derecho de desistimiento. Una vez que tienes acceso, no hay devolución.

## Lecturas y sesiones
• Se piden por email, no en esta web: escribes a la titular, lo habláis y te indica cómo pagar.
• Sesiones: el día y la hora se acuerdan por email y siempre son a partir del día 15 desde que se confirma tu pago. Así tus 14 días de desistimiento terminan antes de la sesión. El enlace de la videollamada te llega por email.
• Puedes cancelar una sesión con reembolso completo hasta 3 días (72 horas) antes de la fecha. Con menos de 3 días, o si no te presentas, no hay reembolso.
• Para cambiar la fecha de una sesión, escribe a la titular hasta 24 horas antes y se busca otra.
• Si es la titular quien cancela la sesión, eliges entre otra fecha o el reembolso completo.
• Lecturas: la titular la prepara para ti y te la envía por email cuando está lista. Hasta que empiece a prepararla, puedes cancelarla con reembolso completo. Si desistes dentro de los 14 días cuando ya ha empezado, pagas solo la parte ya hecha. Una vez que te la ha enviado completa, ya no puedes desistir.

## Derecho de desistimiento
Tienes derecho a desistir de este contrato en un plazo de 14 días sin dar ninguna explicación. El plazo es de 14 días desde el día en que se cierra el contrato.
Para ejercerlo, tienes que comunicarnos tu decisión de desistir del contrato con una declaración clara (por ejemplo, una carta enviada por correo postal o un email) a: {titular}.
Puedes usar el formulario de desistimiento de más abajo, aunque no es obligatorio. También puedes usar el botón «Desistir del contrato» del pie de esta web.
Para cumplir el plazo, basta con que envíes la comunicación de que desistes antes de que terminen los 14 días.

## Consecuencias del desistimiento
Si desistes de este contrato, te devolvemos todos los pagos que hayamos recibido de ti sin demora y, como muy tarde, en 14 días desde el día en que nos llega tu desistimiento. Para la devolución usamos el mismo medio de pago que usaste, salvo que acordemos otro de forma expresa. En ningún caso te cobramos nada por esta devolución.
Si pediste que el servicio (una lectura o una sesión) empezara durante el plazo de desistimiento, tienes que pagarnos una cantidad razonable: la parte que ya se había prestado hasta que nos comunicas que desistes, comparada con el servicio completo.

## Cuándo se pierde el derecho de desistimiento
• Contenido digital (los cursos y los contenidos de la membresía): el derecho se pierde cuando empieza tu acceso, si pediste de forma expresa empezar ya, confirmaste que sabes que así lo pierdes y te enviamos la confirmación por email.
• Servicios (lecturas y sesiones): el derecho se pierde cuando el servicio está prestado por completo, si pediste de forma expresa que empezara antes de que terminen los 14 días y confirmaste que sabes que así lo pierdes.

## Reembolsos
Cuando hay un reembolso, te devolvemos el dinero en un máximo de 14 días, por el mismo medio de pago que usaste.

## Salud y resultados
La astrología, el Human Design y los Gene Keys son herramientas de autoconocimiento y reflexión. Lo que ofrece la titular no es un diagnóstico ni un tratamiento y no sustituye el consejo ni la atención de un médico, un psicoterapeuta, un psicólogo, un abogado o un asesor financiero.
Si tienes un problema de salud física o mental, acude a un profesional. No se prometen resultados concretos: lo que hagas con lo que descubres es decisión tuya.

## Uso de los contenidos
• Todo lo de esta web (textos, vídeos, audios, PDF, lecturas, grabaciones, imágenes y diseños) está protegido por derechos de autor y es de la titular o de quien se indique.
• Con tu compra o tu acceso recibes un derecho personal, no exclusivo e intransferible a usar los contenidos para ti, sin fines comerciales, mientras dure tu acceso.
• No puedes copiar, grabar, compartir, vender ni publicar los contenidos, ni descargar lo que no se ofrece para descargar.
• Los círculos en directo no se pueden grabar ni difundir por tu cuenta, ni se pueden hacer capturas de las demás participantes.

## Tu cuenta
• Tu acceso es solo para ti: no lo compartas ni des a nadie tus datos de acceso ni los enlaces para entrar.
• Si crees que otra persona usa tu cuenta, escribe enseguida a la titular.
• Si alguien incumple estas condiciones de forma grave (por ejemplo, comparte su acceso o falta al respeto en la comunidad), la titular puede bloquear su acceso, avisándole antes siempre que sea posible.

## Comunidad y comentarios
• En los comentarios y en los círculos, trata a todas con respeto. No se permiten insultos, acoso, discriminación (por origen, religión, cultura, orientación sexual, género o identidad), contenido ilegal, publicidad propia ni enlaces de spam.
• Lo que escribes en los comentarios lo ven, con tu nombre, las demás personas que tienen el mismo acceso. Eres responsable de lo que publicas.
• La titular puede quitar los comentarios que no cumplan estas normas o la ley. Si quita algo tuyo, te dice por qué y puedes responder.
• Para avisar de un comentario o un contenido ilegal, escribe a la titular (al email del aviso legal o con el formulario de contacto) diciendo dónde está y por qué crees que es ilegal. Lo revisamos con rapidez y te respondemos.
• Punto de contacto para las autoridades y para ti (Reglamento de Servicios Digitales de la UE): el email del aviso legal, en alemán, español o inglés.

## Qué necesitas
Para ver los contenidos necesitas conexión a internet y un navegador actual. Para los círculos en directo, Zoom (la app o el navegador). La calidad de los vídeos depende de tu conexión y de tu dispositivo.

## Responsabilidad
• La titular responde sin límite cuando hay dolo o negligencia grave, por daños a la vida, al cuerpo o a la salud, y según la ley de responsabilidad por productos defectuosos.
• Por negligencia leve, solo responde si se incumple una obligación esencial del contrato (la que hace posible el contrato y en la que confías), y solo hasta el daño típico que se podía prever.
• Tus derechos legales de garantía no cambian.

## Cambios en estas condiciones
Para lo que ya has comprado valen las condiciones que aceptaste. Si cambian mientras tienes la membresía, te avisamos por email al menos 6 semanas antes. Si no estás de acuerdo, puedes cancelarla sin coste antes de que entren en vigor. Un cambio de precio o de lo esencial de lo que recibes solo vale si lo aceptas.

## Atención y ley aplicable
Escribe al email del aviso legal o usa el formulario de contacto: respondemos en un máximo de 30 días. No se aplica la Convención de las Naciones Unidas sobre la compraventa internacional de mercaderías. Si eres consumidora, conservas siempre la protección que te dan las leyes de tu país de residencia y puedes reclamar ante los tribunales de tu domicilio.`;

/** Las cookies que puede poner la web personal a quien la visita (todas técnicas; las del panel no salen). */
export const COOKIES_LIST_TEXT = `## Las cookies que usa
• cirella_lang: recuerda el idioma que eliges. 1 año.
• cirella_session: mantiene abierta tu sesión cuando entras en tu cuenta. 30 días o hasta que cierras la sesión.
• cirella_hola: recuerda que ya tienes cuenta, para enseñarte el acceso a entrar. 30 días.
• cirella_2fa: guarda 10 minutos el paso de la verificación en dos pasos, solo si la tienes activada.
• cirella_dispositivo: recuerda este dispositivo como de confianza, solo si lo eliges al entrar. 30 días.`;

/** Aviso de la página legal en modo personal sobre los enlaces y códigos de otras marcas. */
export const PERSONAL_THIRD_PARTY_TEXT = `## Enlaces y códigos de descuento
Los enlaces y los códigos de descuento de otras marcas llevan a webs que no son de esta página: cada una tiene sus propias condiciones y su propia política de privacidad. Algunos pueden ser enlaces de afiliación: si compras con ellos, puede que se reciba una comisión, sin que te cueste nada más.

## Productos de pago
Los productos de pago se pagan fuera de esta web, por Bizum o PayPal, como te indique la titular. Lo que recibes y cuándo hay reembolso está en «Condiciones y devoluciones», más arriba.`;

/** El mismo aviso en la web personal que cobra: solo lo que se compra fuera va por su cuenta. */
export const PERSONAL_SALES_THIRD_PARTY_TEXT = `## Enlaces y códigos de descuento
Los enlaces y los códigos de descuento de otras marcas llevan a webs que no son de esta página: cada una tiene sus propias condiciones y su propia política de privacidad. Algunos pueden ser enlaces de afiliación: si compras con ellos, puede que se reciba una comisión, sin que te cueste nada más.

## Productos que se compran en otra web
Si la ficha de un producto lleva a otra web para pagar o reservar (por ejemplo Calendly), las condiciones de venta, los pagos, y los reembolsos de esa compra son los de esa web.`;

/**
 * Cómo se paga en la web personal, según las pasarelas activas (lib/payments): «tarjeta (también
 * Apple Pay y Google Pay), a través de Stripe, o PayPal».
 */
export function personalPaymentMethodsText(keys: readonly string[]): string {
  const parts: string[] = [];
  if (keys.includes("stripe") || keys.includes("simulated")) parts.push("con tarjeta (también Apple Pay y Google Pay) a través de Stripe");
  if (keys.includes("paypal")) parts.push("con PayPal");
  return parts.length ? parts.join(" o ") : "con los medios de pago que se indican al comprar";
}

/** Quién procesa los pagos (privacidad de la web personal que cobra). */
export function personalProcessorsText(keys: readonly string[]): string {
  const names = [keys.includes("stripe") || keys.includes("simulated") ? "Stripe" : null, keys.includes("paypal") ? "PayPal" : null].filter(Boolean);
  if (!names.length) return "Los pagos los procesan pasarelas de pago seguras";
  return `Los pagos los procesa${names.length > 1 ? "n" : ""} ${names.join(" y ")}`;
}

/**
 * Modo personal con cobros en la web (la dueña vende con sus propias cuentas de Stripe y/o PayPal,
 * sin plataforma de por medio): condiciones de venta, cambios y reembolsos y privacidad.
 * BORRADOR igual que el resto: revisar con una asesoría de consumo y protección de datos.
 */
export function renderPersonalSalesTemplates(i: { displayName: string; changeNoticeHours: number; paymentKeys: readonly string[] }): CreatorLegalDocs {
  const methods = personalPaymentMethodsText(i.paymentKeys);
  const terms = `## 1. Quién vende
Estas condiciones regulan las compras en la web de ${i.displayName}. La vendedora es la titular identificada en el aviso legal.

## 2. Productos y precios
Cada ficha describe qué incluye el producto. Los precios se muestran en euros y son el precio final, el mismo que aparece en el resumen de la compra.

## 3. Cómo se compra
El contrato se perfecciona cuando se confirma el pago. Recibirás por email la confirmación con estas condiciones.

## 4. Pago
Se paga ${methods}, en sus páginas seguras. En esta web no se guardan los datos de tu tarjeta ni de tu cuenta de PayPal. Las membresías se renuevan con el mismo medio de pago con el que te uniste.

## 5. Entrega
• Productos digitales: acceso inmediato en tu área de cliente.
• Productos que la vendedora prepara para ti: se empiezan a preparar en cuanto pagas y te llegan en el plazo y por el medio indicados en la ficha.
• Cursos: acceso de por vida mientras el curso exista.
• Sesiones: por videollamada en la fecha reservada, siempre a partir del día 15 desde la compra.
• Talleres: por videollamada en la fecha fija indicada en la ficha. Al tener una fecha de realización determinada, no admiten desistimiento (ver «Cambios y reembolsos»).
• Membresías: empiezas en cuanto pagas, se renuevan automáticamente y puedes cancelarlas desde tu cuenta; mantienes el acceso hasta el final del periodo pagado. Si desistes en los 14 días siguientes al primer pago, te devolvemos la parte proporcional de los días que no hayas disfrutado.

## 6. Desistimiento, cambios y reembolsos
Consulta la sección «Cambios y reembolsos».

## 7. Atención y reclamaciones
Escribe al email del aviso legal. Responderemos en un máximo de 30 días.

## 8. Ley aplicable
Si eres consumidora, conservas siempre la protección que te dan las leyes de tu país de residencia y puedes reclamar ante los tribunales de tu domicilio.`;

  const refunds = renderCreatorLegalTemplates({
    identity: {} as LegalIdentity,
    displayName: i.displayName,
    platformName: "",
    changeNoticeHours: i.changeNoticeHours,
  }).refunds;

  const privacy = `## Qué datos
Tu nombre y tu email; tus compras, reservas y membresías; los contenidos a los que tienes acceso y tu progreso en los cursos; si reservas una lectura, los datos de nacimiento (fecha, hora y lugar) y las respuestas que des para prepararla; los datos de nacimiento que guardes en «Mi energía» (tuyos y de las personas que añadas), y los mensajes que envíes.

## Para qué y con qué base
• Gestionar tu compra o tu reserva, darte acceso y enviarte el enlace para entrar: ejecución del contrato.
• Preparar tu lectura con tus datos de nacimiento y tus respuestas: ejecución del contrato.
• Darte acceso a los contenidos gratuitos que pides: ejecución de lo que solicitas.
• Calcular cartas con los datos de nacimiento que guardas en «Mi energía» y, con la fecha de los tuyos, felicitarte por email el día de tu cumpleaños si recibes las novedades: consentimiento, que das al marcar la casilla al guardarlos (si son de otra persona, confirmas que tienes su permiso). Solo los ves tú; puedes borrarlos cuando quieras desde tu área y se borran del todo. La felicitación la dejas de recibir también al darte de baja de las novedades.
• Cumplir las obligaciones legales: obligación legal.
• Recordarte una vez una compra que dejaste a medias: interés legítimo. Puedes oponerte en cualquier momento.
• Enviarte novedades, solo si marcas la casilla: consentimiento. Puedes retirarlo cuando quieras desde el enlace de cada email o desde tu cuenta.
• Contar las visitas de la página de forma agregada y anónima, sin cookies: interés legítimo.

## Pagos
${personalProcessorsText(i.paymentKeys)} como responsables independientes, con su propia política de privacidad. Aquí no se guardan los datos de tu tarjeta ni de tu cuenta de PayPal.

## Proveedores
Para alojar la web, guardar los archivos y enviar los emails se usan proveedores tecnológicos que tratan los datos solo por encargo y con las garantías del Reglamento General de Protección de Datos. Si alguno está fuera del Espacio Económico Europeo, la transferencia se hace con esas garantías (cláusulas contractuales tipo o el Marco de Privacidad de Datos UE-EE. UU.).

## Cuánto tiempo
Los datos de las compras, el tiempo que exigen las obligaciones mercantiles (en general, 6 años). El resto, mientras mantengas el acceso a los contenidos o hasta que pidas que se borren tus datos; los datos para la lectura de una compra que no se terminó, 30 días. Los de las novedades, hasta que retires tu consentimiento. Los datos de nacimiento guardados en «Mi energía», hasta que los borres.

## Tus derechos
Puedes pedir el acceso, la rectificación, la supresión, la oposición, la limitación y la portabilidad de tus datos escribiendo al email del aviso legal. También puedes reclamar ante la autoridad de protección de datos de tu país (en España, la Agencia Española de Protección de Datos, www.aepd.es).`;

  return { terms, refunds, privacy };
}

/** Textos vigentes de la web personal que cobra: los personalizados por la dueña o, si no, la plantilla. */
export function currentPersonalSalesDocs(
  c: { displayName: string; legalTerms: string | null; legalRefunds: string | null; legalPrivacy: string | null },
  paymentKeys: readonly string[],
  changeNoticeHours: number = SESSION_CHANGE_NOTICE_HOURS,
): CreatorLegalDocs {
  const t = renderPersonalSalesTemplates({ displayName: c.displayName, changeNoticeHours, paymentKeys });
  return { terms: c.legalTerms ?? t.terms, refunds: c.legalRefunds ?? t.refunds, privacy: c.legalPrivacy ?? t.privacy };
}

/**
 * Qué textos legales tiene una página:
 *   · platform: condiciones, reembolsos y privacidad de la plataforma (vende la creadora, Cirella de por medio);
 *   · personal: web personal sin cobros, solo aviso legal y privacidad;
 *   · personal-sales: web personal que cobra con sus propias cuentas (condiciones sin plataforma).
 */
export type LegalKind = "platform" | "personal" | "personal-sales";

export function legalKind(personal: boolean, paymentKeys: readonly string[]): LegalKind {
  return !personal ? "platform" : paymentKeys.length ? "personal-sales" : "personal";
}

/** Privacidad vigente en modo personal: la personalizada por la dueña o, si no, la plantilla. */
export function currentPersonalPrivacy(c: { displayName: string; legalPrivacy: string | null }): string {
  return c.legalPrivacy ?? renderPersonalPrivacy({ displayName: c.displayName });
}

/**
 * Textos que se guardan como versión aceptada (LegalSnapshot): los mismos que enseña la página
 * legal. En la web personal sin cobros, la privacidad personal y las condiciones y devoluciones de lo que se paga
 * en otra web (sin reembolsos de una compra aquí, ni plataforma ni pasarela de pago); si cobra, sus condiciones
 * de venta sin plataforma.
 */
export function acceptedLegalDocs(
  c: LegalIdentity & { displayName: string; legalTerms: string | null; legalRefunds: string | null; legalPrivacy: string | null },
  platformName: string,
  kind: LegalKind,
  paymentKeys: readonly string[] = [],
): CreatorLegalDocs {
  if (kind === "personal") return { terms: c.legalTerms ?? PERSONAL_TERMS_TEXT, refunds: "", privacy: currentPersonalPrivacy(c) };
  if (kind === "personal-sales") return currentPersonalSalesDocs(c, paymentKeys);
  return currentLegalDocs(c, platformName);
}

/** Primer apartado de la privacidad, generado al mostrarla a partir de la identidad. */
export function privacyResponsibleLine(i: Partial<LegalIdentity>): string {
  const parts = [i.legalName, i.legalTaxId, formatLegalAddress(i), i.legalEmail].map((s) => s?.trim()).filter(Boolean);
  const rep = i.legalEuRep?.trim();
  return `## Responsable\n${parts.length ? parts.join(" · ") : "Pendiente de completar"}${rep ? `\n\n## Representante en la Unión Europea\nComo la titular no tiene sede en la Unión Europea, ha nombrado representante en la UE (art. 27 del RGPD). Para todo lo que tenga que ver con tus datos, puedes dirigirte también a:\n\n${rep}` : ""}`;
}

/** Texto plano para el email (anexo del recibo): los apartados en mayúsculas, sin «## ». */
export function legalTextToPlain(text: string): string {
  return text.replace(/^## (.*)$/gm, (_, h: string) => h.toUpperCase());
}

export type LegalTextBlock = { kind: "heading"; text: string } | { kind: "paragraph"; text: string } | { kind: "list"; items: string[] };

/**
 * Trocea un texto legal en apartados («## »), viñetas («• ») y párrafos (líneas seguidas; una
 * línea en blanco los separa). Lo pinta components/legal-text.tsx, siempre como texto (nunca HTML).
 */
/**
 * Un trozo de un texto legal con las líneas de donde sale (start incluida, end no), para escribir encima en
 * Mi página › Aviso legal: un apartado, un párrafo (sus líneas seguidas) o una viñeta. Trocea igual que parseLegalText.
 */
export type LegalSourceBlock = { kind: "heading" | "paragraph" | "item"; text: string; start: number; end: number };

export function legalSourceBlocks(text: string): LegalSourceBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: LegalSourceBlock[] = [];
  let para: { start: number; parts: string[] } | null = null;
  const flush = (i: number) => {
    if (para) out.push({ kind: "paragraph", text: para.parts.join(" "), start: para.start, end: i });
    para = null;
  };
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) flush(i);
    else if (line.startsWith("## ")) {
      flush(i);
      out.push({ kind: "heading", text: line.slice(3).trim(), start: i, end: i + 1 });
    } else if (line.startsWith("•")) {
      flush(i);
      out.push({ kind: "item", text: line.replace(/^•\s*/, ""), start: i, end: i + 1 });
    } else {
      if (!para) para = { start: i, parts: [] };
      para.parts.push(line);
    }
  });
  flush(lines.length);
  return out;
}

const sameText = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/**
 * Cambia un trozo de un texto legal por lo escrito encima. Se busca por lo que decía (`orig`; si sale más de una vez,
 * el más cercano a `near`, su posición en la página): así no importa que otro trozo haya cambiado antes. Lo escrito:
 *   · vacío → el trozo se quita;
 *   · en un apartado, la primera línea es el apartado y las demás, párrafos;
 *   · en una viñeta, cada línea es una viñeta;
 *   · en un párrafo, una línea en blanco empieza otro párrafo.
 * Una línea que empieza por «## » es un apartado nuevo y una por «• », una viñeta. null = ya no está (se cambió antes).
 */
export function replaceLegalBlock(source: string, orig: string, value: string, near = 0): string | null {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks = legalSourceBlocks(source);
  const found = blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => sameText(b.text, orig))
    .sort((x, y) => Math.abs(x.i - near) - Math.abs(y.i - near))[0];
  if (!found) return null;
  const { b } = found;
  const typed = value.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ").trim();
  let next: string[] = [];
  if (typed) {
    const rows = typed.split("\n").map((l) => l.trim());
    if (b.kind === "heading") {
      const [first, ...rest] = rows;
      next = [/^(## |•)/.test(first) ? first : `## ${first}`, ...paragraphs(rest)];
    } else if (b.kind === "item") {
      next = rows.filter(Boolean).map((l) => (/^(## |•)/.test(l) ? l.replace(/^•\s*/, "• ") : `• ${l}`));
    } else {
      next = paragraphs(rows);
    }
  }
  // Un párrafo nuevo al final no se junta con el que venía detrás (p. ej. tras un apartado con texto debajo).
  const after = lines[b.end]?.trim() ?? "";
  const mark = /^(## |•)/;
  if (next.length && after && !mark.test(after) && !mark.test(next[next.length - 1])) next.push("");
  const out = [...lines.slice(0, b.start), ...next, ...lines.slice(b.end)].join("\n");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/** Líneas escritas → párrafos separados por una línea en blanco (los apartados y las viñetas, en su línea). */
function paragraphs(rows: string[]): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    if (cur.length) out.push("", cur.join(" "));
    cur = [];
  };
  for (const r of rows) {
    if (!r) flush();
    else if (/^(## |•)/.test(r)) {
      flush();
      out.push(r.startsWith("•") ? r.replace(/^•\s*/, "• ") : r);
    } else cur.push(r);
  }
  flush();
  return out[0] === "" ? out.slice(1) : out;
}

export function parseLegalText(text: string): LegalTextBlock[] {
  const blocks: LegalTextBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ kind: "list", items: list });
    list = [];
  };
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
    } else if (line.startsWith("## ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "heading", text: line.slice(3).trim() });
    } else if (line.startsWith("•")) {
      flushParagraph();
      list.push(line.replace(/^•\s*/, ""));
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}
