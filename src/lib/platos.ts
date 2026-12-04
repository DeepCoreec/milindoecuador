/*
 * «Qué pedir» / «Lo más pedido» (versión 14, fase 45.2): hasta 3 platos o servicios estrella por ficha, con precio opcional.
 * Los guarda el servidor (migración 0025). Todo lo que viene de la base se lee con cuidado: cualquier cosa rara se ignora.
 */

export type Plato = { nombre: string; precio: number | null };

export const MAX_PLATOS = 3;

/** En restaurantes y cafés se llama «Qué pedir»; en las demás categorías, «Lo más pedido». */
export function tituloPlatos(categoria: string): string {
  return categoria === "restaurantes" || categoria === "cafes" ? "Qué pedir" : "Lo más pedido";
}

/** «$3,50», «$8». Sin precio, vacío. (En Ecuador se escribe con coma en los centavos.) */
export function textoPrecioPlato(precio: number | null): string {
  if (precio === null) return "";
  return `$${Number.isInteger(precio) ? precio : precio.toFixed(2).replace(".", ",")}`;
}

/**
 * Lee el precio que escribe el dueño: «3,50», «3.5», «8» o vacío (= sin precio). Devuelve NaN si no es un precio
 * válido (hasta 4 cifras y 2 decimales), para que la validación lo rechace.
 */
export function leerPrecio(texto: string): number | null {
  const t = texto.trim().replace(/^\$\s*/, "");
  if (t === "") return null;
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(t)) return Number.NaN;
  return Math.round(Number(t.replace(",", ".")) * 100) / 100;
}

/** Lo que devuelve la base (`position`, `name`, `price_usd`) → platos en orden, como mucho 3. */
export function leerPlatos(filas: unknown): Plato[] {
  if (!Array.isArray(filas)) return [];
  const platos: { posicion: number; plato: Plato }[] = [];
  for (const f of filas) {
    if (!f || typeof f !== "object") continue;
    const { position, name, price_usd } = f as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim() || typeof position !== "number") continue;
    const precio = price_usd === null || price_usd === undefined ? null : Number(price_usd);
    platos.push({ posicion: position, plato: { nombre: name.trim().slice(0, 60), precio: precio !== null && Number.isFinite(precio) && precio >= 0 ? precio : null } });
  }
  return platos.sort((a, b) => a.posicion - b.posicion).slice(0, MAX_PLATOS).map((x) => x.plato);
}
