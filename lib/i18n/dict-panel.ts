import { addEntries } from "./dict";
import { EMAIL } from "./dict/email";
import { PANEL } from "./dict/panel";

// Los textos del panel y de los emails (vistas previas, plantillas): solo cuando se carga el panel (lib/i18n/dict-split.ts).
addEntries(PANEL);
addEntries(EMAIL);
