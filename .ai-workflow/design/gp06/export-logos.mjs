import { writeFileSync } from "node:fs";
import { sealMark, sunMark, lotusMark, wordmark } from "./motifs.js";
const marks = { a: ["an-trien", sealMark], b: ["mat-troi-trong-dong", sunMark], c: ["hoa-sen-nha-tho", lotusMark] };
for (const [k, [name, fn]] of Object.entries(marks)) {
  writeFileSync(`logos/${k}-${name}-icon.svg`, fn({ size: 512 }));
  writeFileSync(`logos/${k}-${name}-ngang.svg`, wordmark({ mark: fn({ size: 64 }), size: 128 }));
}
