"use client";

import { useActionState } from "react";
import { guardarPlatos, type EstadoDueno } from "@/acciones/dueno";
import { clasesBoton } from "@/components/ui/Boton";
import { claseEntrada } from "@/components/ui/clasesFormulario";
import { MAX_PLATOS, type Plato } from "@/lib/platos";

const inicial: EstadoDueno = { estado: "inicio" };

/**
 * «Qué pedir» / «Lo más pedido» en «Mi negocio» (versión 14, 45.2): hasta 3 platos o servicios estrella con precio
 * opcional. Todo es opcional: con las 3 filas vacías, la ficha no muestra la sección.
 */
export function PlatosEstrella({ lugar, titulo, platos }: { lugar: string; titulo: string; platos: Plato[] }) {
  const [r, accion, guardando] = useActionState(guardarPlatos, inicial);
  return (
    <section aria-labelledby="t-platos" className="grid gap-5 rounded-xl border border-linea bg-papel-alto p-6">
      <div className="grid gap-1">
        <h2 id="t-platos" className="m-0 text-xl leading-[26px] font-semibold">
          {titulo}
        </h2>
        <p className="m-0 text-[15px] leading-[22px] text-rio-suave">
          Lo primero que una persona quiere saber: ¿qué pido aquí? Escribe hasta {MAX_PLATOS} platos o servicios estrella, con su precio si
          quieres. Salen arriba en tu ficha. Sin teléfonos ni enlaces.
        </p>
      </div>

      <form action={accion} className="grid gap-4">
        <input type="hidden" name="lugar" value={lugar} />
        {Array.from({ length: MAX_PLATOS }, (_, k) => k + 1).map((n) => (
          <div key={n} className="grid grid-cols-[1fr_7.5rem] gap-3">
            <div className="grid gap-1.5">
              <label htmlFor={`p-nombre-${n}`} className="text-[15px] leading-5 font-semibold">
                Plato o servicio {n}
              </label>
              <input id={`p-nombre-${n}`} name={`nombre_${n}`} maxLength={60} defaultValue={platos[n - 1]?.nombre ?? ""} autoComplete="off" className={claseEntrada} />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor={`p-precio-${n}`} className="text-[15px] leading-5 font-semibold">
                Precio ($)
              </label>
              <input
                id={`p-precio-${n}`}
                name={`precio_${n}`}
                inputMode="decimal"
                maxLength={7}
                placeholder="3,50"
                autoComplete="off"
                defaultValue={platos[n - 1]?.precio != null ? String(platos[n - 1]!.precio).replace(".", ",") : ""}
                className={claseEntrada}
              />
            </div>
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={guardando} className={clasesBoton("principal")}>
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
        {r.estado !== "inicio" && r.mensaje && (
          <div role={r.estado === "error" ? "alert" : "status"} className={`grid gap-1 text-sm leading-5 font-semibold ${r.estado === "error" ? "text-error" : "text-exito"}`}>
            <p className="m-0">{r.mensaje}</p>
            {r.errores?.map((e) => (
              <p key={e} className="m-0 font-normal">
                {e}
              </p>
            ))}
          </div>
        )}
      </form>
    </section>
  );
}
