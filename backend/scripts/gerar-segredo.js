// Gera o JWT_SECRET (segredo que assina os tokens de login) e grava no backend/.env.
// Uso: npm run gerar-segredo
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const arquivo = fileURLToPath(new URL("../.env", import.meta.url));
const atual = existsSync(arquivo) ? readFileSync(arquivo, "utf8") : "";
const existente = /^JWT_SECRET=(.+)$/m.exec(atual);

if (existente) {
  console.log("O .env já tem um JWT_SECRET. Nada foi alterado.");
  console.log("\nPara o Render, use este mesmo valor:\n");
  console.log(existente[1].trim());
} else {
  const segredo = randomBytes(32).toString("hex");
  const quebra = atual && !atual.endsWith("\n") ? "\n" : "";
  appendFileSync(arquivo, `${quebra}JWT_SECRET=${segredo}\n`);
  console.log("JWT_SECRET criado e salvo em backend/.env.");
  console.log("\nGuarde este valor para colocar no Render (não envie para o GitHub):\n");
  console.log(segredo);
}
