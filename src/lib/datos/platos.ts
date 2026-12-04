import type { SupabaseClient } from "@supabase/supabase-js";
import { leerPlatos, type Plato } from "@/lib/platos";

/**
 * Los platos estrella de una ficha (migración 0025). Si la tabla todavía no existe (la migración no se aplicó) o algo
 * falla, devuelve «ninguno»: la ficha se ve como siempre y no se rompe nada.
 */
export async function leerPlatosDe(db: SupabaseClient, lugarId: string): Promise<Plato[]> {
  try {
    const { data, error } = await db.from("place_dishes").select("position, name, price_usd").eq("place_id", lugarId).order("position");
    return error ? [] : leerPlatos(data);
  } catch {
    return [];
  }
}
