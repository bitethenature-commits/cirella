/**
 * Una página extra que no existe (o en borrador) da el 404 de la web de la creadora, con su plantilla, su diseño y
 * sus textos (Mi página › Otras páginas › Página no encontrada). En la web personal también llegan aquí, por el
 * rewrite de /<tramo> (middleware.ts), las direcciones mal escritas (/abcd) y las de otras usuarias (/maria).
 */
export { default } from "../../not-found";
