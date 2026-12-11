/**
 * Vuelve a generar lib/i18n/dict/shared.ts: los textos del panel, los emails y los modelos que hacen falta también
 * fuera de su parte (lib/i18n/dict-split.ts).
 *   npm run i18n:shared
 */
import fs from "node:fs";
import path from "node:path";
import { ORDERED } from "../lib/i18n/dict-all";
import { sharedEntries, sharedFile, sourceFiles } from "../lib/i18n/dict-split";

const root = path.resolve(__dirname, "..");
const entries = sharedEntries(ORDERED, sourceFiles(root));
fs.writeFileSync(path.join(root, "lib/i18n/dict/shared.ts"), sharedFile(entries));
console.log(`lib/i18n/dict/shared.ts: ${Object.keys(entries).length} textos compartidos`);
