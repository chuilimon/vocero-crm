/**
 * Demo de integración (Opción A): un sistema externo —p. ej. SuiteCRM— opera
 * Vocero solo por la API pública v1. Requiere la app con API_V1=on y el
 * WhatsApp simulado (WA_MOCK_ENABLED=true). Uso:
 *   VOCERO_API_KEY=vk_... node demo-integracion/demo-api.mjs
 */
const BASE = process.env.VOCERO_URL ?? "http://localhost:3000";
const KEY = process.env.VOCERO_API_KEY;
if (!KEY) { console.error("Falta VOCERO_API_KEY"); process.exit(1); }

async function api(method, path, body) {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
  return json;
}
const paso = (n, t) => console.log(`\n── ${n}. ${t}`);
const tel = "52155" + String(Date.now()).slice(-8);

paso(1, "Un cliente escribe por WhatsApp (simulado, como lo mandaría Meta)");
await fetch(`${BASE}/api/dev/wa-mock/inbound`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ phoneNumberId: "PN-DEMO-1", from: tel, name: "Laura Méndez",
    text: "Hola, ¿tienen consulta disponible el lunes por la tarde?" }),
});
await new Promise((r) => setTimeout(r, 1500));
console.log(`   ${tel} → «Hola, ¿tienen consulta disponible el lunes por la tarde?»`);

paso(2, "El sistema externo lee las conversaciones nuevas (GET /conversations)");
const convs = await api("GET", "/conversations");
const lista = convs.conversations ?? convs.data ?? convs;
const conv = lista.find((c) => JSON.stringify(c).includes(tel.slice(-8)));
console.log(`   ${lista.length} conversaciones; la nueva: ${conv?.id} (${conv?.contact?.name ?? conv?.contactName ?? "?"})`);

paso(3, "Lee los mensajes del hilo (GET /conversations/{id}/messages)");
const msgs = await api("GET", `/conversations/${conv.id}/messages`);
for (const m of (msgs.messages ?? msgs.data ?? [])) console.log(`   [${m.direction}] ${m.body ?? m.text ?? m.type}`);

paso(4, "Contesta por WhatsApp (POST /conversations/{id}/messages)");
await api("POST", `/conversations/${conv.id}/messages`, { text: "¡Hola Laura! Sí, el lunes tenemos 4:00 y 5:30 pm. ¿Cuál te acomoda?" });
const outbox = (await (await fetch(`${BASE}/api/dev/wa-mock/outbox`)).json()).outbox ?? [];
const ultimo = outbox.at(-1);
console.log(`   Salió hacia "Meta": para ${ultimo?.body?.to ?? ultimo?.to} → «${ultimo?.body?.text?.body ?? JSON.stringify(ultimo).slice(0, 80)}»`);

paso(5, "Deja una nota interna (POST /conversations/{id}/notes)");
await api("POST", `/conversations/${conv.id}/notes`, { texto: "Sincronizado desde SuiteCRM: Lead #LD-1042" });
console.log("   Nota guardada");

paso(6, "Mueve el lead en el pipeline (PATCH /leads/{id})");
const { stages } = await api("GET", "/pipeline/stages");
const interesado = stages.find((s) => /interes/i.test(s.name)) ?? stages[1];
const { lead } = await api("GET", `/contacts/${conv.contact.id}`);
const leadId = lead?.id;
if (leadId) {
  await api("PATCH", `/leads/${leadId}`, { stageId: interesado.id, amountCents: 80000, currency: "MXN" });
  console.log(`   Lead ${leadId} → «${interesado.name}», $800 MXN`);
} else console.log("   (la conversación no trae leadId en esta versión)");

paso(7, "Da de alta un contacto que vino de SuiteCRM (POST /contacts)");
const nuevo = await api("POST", "/contacts", { name: "Roberto Salas (desde SuiteCRM)", phone: "5215598765432", source: "otro", notes: "Origen: SuiteCRM" });
console.log(`   Contacto creado: ${nuevo.contact?.id ?? nuevo.id}`);
console.log("\n✔ Demo completa: todo lo anterior ya se ve en la Bandeja y el Pipeline de Vocero.");
