import { describe, expect, it } from "vitest";
import { leerPlatos, leerPrecio, textoPrecioPlato, tituloPlatos } from "@/lib/platos";
import { esquemaPlatos } from "@/lib/validacion/dueno";

const LUGAR = "00000000-0000-4000-8000-000000000001";

describe("«Qué pedir» (fase 45.2)", () => {
  it("el título cambia según la categoría", () => {
    expect(tituloPlatos("restaurantes")).toBe("Qué pedir");
    expect(tituloPlatos("cafes")).toBe("Qué pedir");
    expect(tituloPlatos("hoteles")).toBe("Lo más pedido");
    expect(tituloPlatos("")).toBe("Lo más pedido");
  });

  it("el precio se escribe como en Ecuador", () => {
    expect(textoPrecioPlato(3.5)).toBe("$3,50");
    expect(textoPrecioPlato(8)).toBe("$8");
    expect(textoPrecioPlato(0)).toBe("$0");
    expect(textoPrecioPlato(null)).toBe("");
  });

  it("lee lo que escribe el dueño: coma, punto, signo $ o vacío", () => {
    expect(leerPrecio("3,50")).toBe(3.5);
    expect(leerPrecio("3.5")).toBe(3.5);
    expect(leerPrecio(" $ 12 ")).toBe(12);
    expect(leerPrecio("")).toBeNull();
    expect(leerPrecio("   ")).toBeNull();
    expect(leerPrecio("0")).toBe(0);
  });

  it("un precio raro se rechaza (NaN), no se adivina", () => {
    for (const malo of ["abc", "3,505", "-2", "1e3", "12345", "3,", ",5", "3 y 4", "0x10", "<script>", "Infinity", "NaN"]) {
      expect(Number.isNaN(leerPrecio(malo)), malo).toBe(true);
    }
  });

  it("lee los platos de la base en orden y con tolerancia", () => {
    expect(
      leerPlatos([
        { position: 2, name: "Ceviche", price_usd: "8.00" },
        { position: 1, name: "Encebollado", price_usd: 3.5 },
        { position: 3, name: "Bolón", price_usd: null },
      ]),
    ).toEqual([
      { nombre: "Encebollado", precio: 3.5 },
      { nombre: "Ceviche", precio: 8 },
      { nombre: "Bolón", precio: null },
    ]);
  });

  it("cualquier cosa rara de la base se ignora y no rompe la ficha", () => {
    expect(leerPlatos(null)).toEqual([]);
    expect(leerPlatos("hola")).toEqual([]);
    expect(leerPlatos([null, 5, "x", {}, { position: 1 }, { position: "1", name: "A" }, { position: 1, name: "   " }])).toEqual([]);
    expect(leerPlatos([{ position: 1, name: "Seco", price_usd: -5 }])).toEqual([{ nombre: "Seco", precio: null }]);
    expect(leerPlatos([{ position: 1, name: "Seco", price_usd: "no es número" }])).toEqual([{ nombre: "Seco", precio: null }]);
    const cuatro = [1, 2, 3, 4].map((n) => ({ position: n, name: `Plato ${n}`, price_usd: null }));
    expect(leerPlatos(cuatro)).toHaveLength(3);
    expect(leerPlatos([{ position: 1, name: "x".repeat(500), price_usd: null }])[0]!.nombre).toHaveLength(60);
  });

  it("la validación acepta de 0 a 3 platos válidos", () => {
    expect(esquemaPlatos.safeParse({ lugar: LUGAR, platos: [] }).success).toBe(true);
    const r = esquemaPlatos.safeParse({ lugar: LUGAR, platos: [{ nombre: "  Encebollado mixto ", precio: 3.5 }, { nombre: "Bolón", precio: null }] });
    expect(r.success && r.data.platos[0]!.nombre).toBe("Encebollado mixto");
  });

  it("la validación rechaza lo que no debe", () => {
    const mal = (platos: unknown, lugar: unknown = LUGAR) => esquemaPlatos.safeParse({ lugar, platos }).success;
    expect(mal([{ nombre: "A", precio: null }])).toBe(false); // muy corto
    expect(mal([{ nombre: "x".repeat(61), precio: null }])).toBe(false); // muy largo
    expect(mal([{ nombre: "Plato‮trampa", precio: null }])).toBe(false); // carácter invisible
    expect(mal([{ nombre: "Plato\u0000", precio: null }])).toBe(false);
    expect(mal([{ nombre: "Seco", precio: Number.NaN }])).toBe(false);
    expect(mal([{ nombre: "Seco", precio: -1 }])).toBe(false);
    expect(mal([{ nombre: "Seco", precio: 1000.01 }])).toBe(false);
    expect(mal([{ nombre: "Seco", precio: "3" }])).toBe(false); // el precio es número
    expect(mal([1, 2, 3, 4].map((n) => ({ nombre: `Plato ${n}`, precio: null })))).toBe(false); // más de 3
    expect(mal([{ nombre: "Seco", precio: null }], "no-es-un-id")).toBe(false);
    expect(mal([{ nombre: "Seco", precio: null }], null)).toBe(false);
    expect(mal("no-es-una-lista")).toBe(false);
  });
});
