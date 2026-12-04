import type { SupabaseClient } from "@supabase/supabase-js";
import { ESPECIALIDADES, IDIOMAS, leerLista } from "@/lib/guias";
import { leerPlatosDe } from "./platos";
import { urlPublicaFoto, urlPublicaVideo } from "@/lib/fotos";
import { leerHorario } from "@/lib/horario";
import { enlacesDeFila } from "@/lib/redes";
import { datosDe, TEXTO_CATEGORIA } from "./textos";
import type { Categoria, Ciudad, LugarDetalle, LugarResumen } from "./tipos";

/*
 * Lectura desde Supabase. Solo consultas de lectura con la clave pública:
 * las reglas RLS ya esconden borradores, lugares ocultos y reseñas ocultas.
 * Cada función devuelve la misma forma que los datos de muestra.
 */

type FilaLugar = {
  id: string;
  slug: string;
  name: string;
  sector: string;
  price_level: number | null;
  short_fact: string | null;
  is_featured: boolean;
  featured_until: string | null;
  is_verified: boolean;
  accredited_at?: string | null;
  categories: { slug: string } | null;
  place_photos?: { storage_path: string; alt_text: string; sort_order: number }[];
};

type FilaDetalle = FilaLugar & {
  description: string;
  hours: string | null;
  address: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  opening_hours: unknown;
  whatsapp: string | null;
  website: string | null;
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  guide_languages?: string[] | null;
  guide_specialties?: string[] | null;
  guide_zones?: string | null;
  place_videos: { storage_path: string; poster_path: string | null; duration_seconds: number | string } | null;
  place_photos: { storage_path: string; alt_text: string; sort_order: number }[];
};

type FilaResena = {
  id: string;
  user_id: string;
  stars: number;
  text: string;
  owner_reply: string | null;
  created_at: string;
  profiles: { display_name: string } | null;
};

const COLUMNAS =
  "id, slug, name, sector, price_level, short_fact, is_featured, featured_until, is_verified, accredited_at, categories!inner(slug), place_photos(storage_path, alt_text, sort_order)";

function fallo(que: string, error: { message: string }): never {
  throw new Error(`No se pudo leer ${que} desde la base: ${error.message}`);
}

/** El destacado vale mientras no haya vencido su fecha. */
function destacadoVigente(f: FilaLugar, ahora: number) {
  return f.is_featured && (!f.featured_until || new Date(f.featured_until).getTime() > ahora);
}

/** La primera foto del lugar (la que el dueño o el admin puso primero), para las tarjetas de las listas. */
function portada(f: FilaLugar) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const p = [...(f.place_photos ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
  return p && base ? { src: urlPublicaFoto(base, p.storage_path), alt: p.alt_text } : null;
}

function aResumen(f: FilaLugar, nota: Map<string, { promedio: number; cantidad: number }>, ahora: number): LugarResumen {
  const categoria = f.categories?.slug ?? "";
  const n = nota.get(f.id);
  const precio = f.price_level === 1 || f.price_level === 2 || f.price_level === 3 ? f.price_level : null;
  return {
    slug: f.slug,
    categoria,
    nombre: f.name,
    sector: f.sector,
    datos: datosDe(categoria, f.sector),
    promedio: n ? n.promedio : null,
    cantidad: n ? n.cantidad : 0,
    precio,
    destacado: destacadoVigente(f, ahora),
    verificado: f.is_verified,
    acreditado: categoria === "guias" && !!f.accredited_at,
    extra: f.short_fact ?? undefined,
    ejemplo: false,
    foto: portada(f),
  };
}

async function notas(db: SupabaseClient, ids: string[]) {
  const mapa = new Map<string, { promedio: number; cantidad: number }>();
  if (ids.length === 0) return mapa;
  const { data, error } = await db.from("place_ratings").select("place_id, average_stars, review_count").in("place_id", ids);
  if (error) fallo("las calificaciones", error);
  for (const r of data ?? []) mapa.set(r.place_id, { promedio: Number(r.average_stars), cantidad: r.review_count });
  return mapa;
}

export async function leerCiudades(db: SupabaseClient): Promise<Ciudad[]> {
  const { data, error } = await db.from("cities").select("slug, name").eq("active", true).order("name");
  if (error) fallo("las ciudades", error);
  return (data ?? []).map((c) => ({ slug: c.slug, nombre: c.name }));
}

export async function leerCategorias(db: SupabaseClient): Promise<Categoria[]> {
  const { data, error } = await db.from("categories").select("slug, name, is_main").order("sort_order");
  if (error) fallo("las categorías", error);
  return (data ?? []).map((c) => ({
    slug: c.slug,
    nombre: c.name,
    principal: c.is_main,
    nombreCorto: TEXTO_CATEGORIA[c.slug]?.nombreCorto,
    bajada: TEXTO_CATEGORIA[c.slug]?.bajada ?? `Lugares de ${c.name.toLowerCase()} recomendados por la gente.`,
  }));
}

/** Todos los lugares publicados de una ciudad, con su calificación. */
export async function leerLugaresDeCiudad(db: SupabaseClient, ciudad: string): Promise<LugarResumen[]> {
  const { data, error } = await db
    .from("places")
    .select(`${COLUMNAS}, cities!inner(slug)`)
    .eq("cities.slug", ciudad)
    .eq("status", "publicado")
    .returns<FilaLugar[]>();
  if (error) fallo("los lugares", error);
  const filas = data ?? [];
  const nota = await notas(db, filas.map((f) => f.id));
  const ahora = Date.now();
  return filas.map((f) => aResumen(f, nota, ahora));
}

/**
 * Búsqueda (versión 3, paso 12.2): la base busca (función buscar_lugares, migración 0010) y devuelve solo los ids
 * que coinciden, en orden; aquí se leen esos lugares con su calificación. Ya no se traen todos los de la ciudad.
 */
export async function buscarEnBase(db: SupabaseClient, ciudad: string, q: string): Promise<LugarResumen[]> {
  const { data: ids, error } = await db.rpc("buscar_lugares", { q, ciudad });
  if (error) fallo("la búsqueda", error);
  const orden = ((ids ?? []) as { id: string }[]).map((f) => f.id);
  if (!orden.length) return [];
  const { data, error: e2 } = await db.from("places").select(COLUMNAS).in("id", orden).eq("status", "publicado").returns<FilaLugar[]>();
  if (e2) fallo("los lugares", e2);
  const filas = data ?? [];
  const nota = await notas(db, filas.map((f) => f.id));
  const ahora = Date.now();
  const posicion = new Map(orden.map((id, i) => [id, i]));
  return filas.sort((a, b) => posicion.get(a.id)! - posicion.get(b.id)!).map((f) => aResumen(f, nota, ahora));
}

/** Un lugar con sus fotos y sus últimas reseñas visibles. */
export async function leerLugar(db: SupabaseClient, urlBase: string, ciudad: string, categoria: string, slug: string): Promise<LugarDetalle | null> {
  const { data, error } = await db
    .from("places")
    .select(`${COLUMNAS}, description, hours, address, latitude, longitude, opening_hours, whatsapp, website, facebook, instagram, tiktok, youtube, guide_languages, guide_specialties, guide_zones, place_videos(storage_path, poster_path, duration_seconds), cities!inner(slug)`)
    .eq("cities.slug", ciudad)
    .eq("categories.slug", categoria)
    .eq("slug", slug)
    .eq("status", "publicado")
    .returns<FilaDetalle[]>()
    .maybeSingle();
  if (error) fallo("el lugar", error);
  if (!data) return null;

  const [nota, platos, resenas] = await Promise.all([
    notas(db, [data.id]),
    leerPlatosDe(db, data.id),
    db
      .from("reviews")
      .select("id, user_id, stars, text, owner_reply, created_at, profiles(display_name)")
      .eq("place_id", data.id)
      .eq("status", "visible")
      .order("created_at", { ascending: false })
      .limit(10)
      .returns<FilaResena[]>(),
  ]);
  if (resenas.error) fallo("las reseñas", resenas.error);

  const fotos = [...data.place_photos]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((f) => ({
      src: urlPublicaFoto(urlBase, f.storage_path),
      alt: f.alt_text,
    }));

  return {
    ...aResumen(data, nota, Date.now()),
    id: data.id,
    platos,
    descripcion: data.description,
    horario: data.hours,
    direccion: data.address,
    horarioDias: leerHorario(data.opening_hours),
    ubicacion: data.latitude != null && data.longitude != null ? { lat: Number(data.latitude), lng: Number(data.longitude) } : null,
    whatsapp: data.whatsapp,
    enlaces: enlacesDeFila(data),
    guia:
      categoria === "guias"
        ? {
            idiomas: leerLista(data.guide_languages, IDIOMAS).map((c) => IDIOMAS[c]),
            especialidades: leerLista(data.guide_specialties, ESPECIALIDADES).map((c) => ESPECIALIDADES[c]),
            zonas: data.guide_zones ?? null,
          }
        : null,
    // La regla de la base (0009) ya esconde los videos ocultos
    video: data.place_videos
      ? {
          src: urlPublicaVideo(urlBase, data.place_videos.storage_path),
          portada: data.place_videos.poster_path ? urlPublicaVideo(urlBase, data.place_videos.poster_path) : null,
          duracion: Number(data.place_videos.duration_seconds),
        }
      : null,
    fotos,
    resenas: (resenas.data ?? []).map((r) => ({
      id: r.id,
      autorId: r.user_id,
      autor: r.profiles?.display_name ?? "Visitante",
      fecha: r.created_at,
      estrellas: Math.min(5, Math.max(1, r.stars)) as 1 | 2 | 3 | 4 | 5,
      texto: r.text,
      respuesta: r.owner_reply ?? undefined,
    })),
  };
}
