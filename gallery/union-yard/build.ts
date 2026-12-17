// node --import tsx gallery/union-yard/build.ts <path.html>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundleEntry, htmlPage } from "../../src/browser/bundle.js";

const path=process.argv[2];
if (!path) {console.error("Supply the output HTML path"); process.exit(1);}
const css=["../../src/browser/figure.css","yard.css"].map(name=>readFileSync(join(import.meta.dirname,name),"utf8")).join("\n");
const standalone=path.endsWith(".html");
if(!standalone)mkdirSync(path,{recursive:true});
writeFileSync(standalone?path:join(path,"index.html"),htmlPage({title:"Union Yard · Dapple",css,js:await bundleEntry(join(import.meta.dirname,"viewer.ts"))}));
