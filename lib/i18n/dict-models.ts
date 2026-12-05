import { addEntries } from "./dict";
import { MODELS } from "./dict/models";

// Los textos de los modelos de los cursos (cartas, Luna, oráculo, runas…): solo cuando se carga uno (lib/i18n/dict-split.ts).
addEntries(MODELS);
