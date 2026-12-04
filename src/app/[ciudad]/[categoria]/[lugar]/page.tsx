import type { Metadata } from "next";
import { CATASTRO_MINTUR, enFrase } from "@/lib/guias";
import { getRecorridosDeGuia } from "@/lib/datos/recorridos";
import { textoPrecio } from "@/lib/recorridos";
import { textoDuracion } from "@/lib/validacion/recorridos";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Cabecera } from "@/components/layout/Cabecera";
import { Migas } from "@/components/layout/Migas";
import { Pie } from "@/components/layout/Pie";
import { Estrellas } from "@/components/lugares/Estrellas";
import { BotonCompartir } from "@/components/lugares/BotonCompartir";
import { BotonGuardar } from "@/components/lugares/BotonGuardar";
import { RedesLugar } from "@/components/lugares/RedesLugar";
import { ReportarLugar } from "@/components/lugares/ReportarLugar";
import { VideoFicha } from "@/components/lugares/VideoFicha";
import { AbiertoAhora } from "@/components/lugares/AbiertoAhora";
import { ContarVista, EnlaceContado } from "@/components/lugares/Estadisticas";
import { Galeria } from "@/components/lugares/Galeria";
import { InsigniasLugar } from "@/components/lugares/InsigniasLugar";
import { Resenas } from "@/components/lugares/Resenas";
import { FormResena } from "@/components/resenas/FormResena";
import { clasesBoton } from "@/components/ui/Boton";
import { IconoConversacion, IconoCorazon, IconoUbicacion } from "@/components/ui/iconos";
import { obtenerUsuario } from "@/lib/auth";
import { esFavorito, getMiResena } from "@/lib/datos/cuenta";
import { getCategoria, getCiudad, getLugar, tonoDeCategoria } from "@/lib/datos/lugares";
import { enlaceComoLlegar, enlaceWhatsApp, mostrarWhatsApp } from "@/lib/enlaces";
import { resumenHorario } from "@/lib/horario";
import { textoPrecioPlato, tituloPlatos } from "@/lib/platos";
import { enlaceRutaGoogle, enlaceRutaWaze } from "@/lib/ubicacion";
import { paraCompartir } from "@/lib/sitio";

const PRECIOS = { 1: ["$", "económico"], 2: ["$$", "medio"], 3: ["$$$", "alto"] } as const;

type Props = PageProps<"/[ciudad]/[categoria]/[lugar]">;

/** Carga ciudad, categoría y lugar una sola vez por visita (la usan los metadatos y la página). */
const cargar = cache(async (ciudadSlug: string, categoriaSlug: string, lugarSlug: string) => {
  const [ciudad, categoria, lugar] = await Promise.all([
    getCiudad(ciudadSlug),
    getCategoria(categoriaSlug),
    getLugar(ciudadSlug, categoriaSlug, lugarSlug),
  ]);
  if (!ciudad || !categoria || !lugar) notFound();
  return { ciudad, categoria, lugar };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const { ciudad, categoria, lugar } = await cargar(p.ciudad, p.categoria, p.lugar);
  const resumen = lugar.descripcion.replace(/^\[Ejemplo\]\s*/, "");
  const descripcion = resumen.length > 155 ? `${resumen.slice(0, 154).trimEnd()}…` : resumen;
  return {
    title: `${lugar.nombre} · ${categoria.nombre} en ${ciudad.nombre}`,
    description: descripcion,
    ...paraCompartir(`${lugar.nombre} · ${ciudad.nombre}`, descripcion, `/${ciudad.slug}/${categoria.slug}/${lugar.slug}`),
    // Los negocios de ejemplo no deben aparecer en Google
    robots: lugar.ejemplo ? { index: false, follow: false } : undefined,
  };
}

export default async function FichaLugar({ params }: Props) {
  const p = await params;
  const { ciudad, categoria, lugar } = await cargar(p.ciudad, p.categoria, p.lugar);
  const whatsapp = enlaceWhatsApp(lugar.whatsapp, lugar.nombre);
  // Con la ubicación exacta abre la ruta ya trazada; sin ella, busca el lugar por nombre y dirección
  const comoLlegar = lugar.ubicacion ? enlaceRutaGoogle(lugar.ubicacion) : enlaceComoLlegar(lugar.nombre, lugar.direccion, ciudad.nombre);
  // Versión 13: un guía es una persona; "Cómo llegar" solo si puso un punto de encuentro con ubicación
  const conRuta = categoria.slug !== "guias" || !!lugar.ubicacion;
  const precio = lugar.precio ? PRECIOS[lugar.precio] : null;
  // Parques, miradores y lugares públicos no son negocios: no se les ofrece "Pide destacarlo" (fase 24)
  const esNegocio = !!lugar.whatsapp || !["turismo", "paseos", "naturaleza"].includes(categoria.slug);
  const ruta = `/${ciudad.slug}/${categoria.slug}/${lugar.slug}`;
  const usuario = await obtenerUsuario();
  const recorridos = lugar.guia && lugar.id ? await getRecorridosDeGuia(lugar.id) : [];
  const [miResena, guardado] = usuario && lugar.id ? await Promise.all([getMiResena(lugar.id, usuario.id), esFavorito(lugar.id)]) : [null, false];

  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 text-rio md:px-8">
        <Migas
          pasos={[
            { texto: ciudad.nombre, href: `/${ciudad.slug}` },
            { texto: categoria.nombre, href: `/${ciudad.slug}/${categoria.slug}` },
            { texto: lugar.nombre },
          ]}
        />
        {lugar.id && <ContarVista lugar={lugar.id} />}
        <Galeria fotos={lugar.fotos} tono={tonoDeCategoria(categoria.slug)} />

        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 pt-8 pb-16 [grid-template-areas:'cab'_'info'_'resto'] min-[900px]:grid-cols-[minmax(0,1fr)_360px] min-[900px]:items-start min-[900px]:gap-x-16 min-[900px]:gap-y-10 min-[900px]:[grid-template-areas:'cab_info'_'resto_info']">
          <div className="grid min-w-0 gap-3 [grid-area:cab]">
            <InsigniasLugar lugar={lugar} className="flex flex-wrap gap-2" />
            <h1 className="m-0 font-rotulo text-[32px] leading-[38px] font-normal tracking-[-0.01em] text-balance md:text-[48px] md:leading-[54px]">{lugar.nombre}</h1>
            <p className="m-0 text-base leading-6 text-rio-suave">
              {lugar.datos}
              {precio && `, precio ${precio[1]} (${precio[0]})`}
            </p>
            <Estrellas promedio={lugar.promedio} cantidad={lugar.cantidad} />
            {lugar.horarioDias && <AbiertoAhora horario={lugar.horarioDias} />}
            <div className="mt-2 flex flex-wrap gap-3">
              {whatsapp && (
                <EnlaceContado lugar={lugar.id} tipo="whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer" className={clasesBoton("whatsapp")}>
                  <IconoConversacion />
                  Escribir por WhatsApp
                </EnlaceContado>
              )}
              {conRuta && (
                <EnlaceContado lugar={lugar.id} tipo="route" href={comoLlegar} target="_blank" rel="noopener noreferrer" className={clasesBoton("secundario")}>
                  <IconoUbicacion />
                  Cómo llegar
                </EnlaceContado>
              )}
              {lugar.id &&
                (usuario ? (
                  <BotonGuardar lugar={lugar.id} ruta={ruta} guardado={guardado} />
                ) : (
                  <Link href={`/entrar?siguiente=${encodeURIComponent(ruta)}`} className={clasesBoton("secundario")}>
                    <IconoCorazon />
                    Guardar
                  </Link>
                ))}
              <BotonCompartir titulo={`${lugar.nombre} · Mi Lindo Ecuador`} texto={`Mira ${lugar.nombre} en Mi Lindo Ecuador`} />
            </div>
          </div>

          {/* Versión 4: en el celular, WhatsApp y Cómo llegar siempre a mano en una barra fija abajo */}
          <div className="mle-barra-acciones fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-linea bg-papel-alto px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-flotante min-[900px]:hidden">
            {whatsapp && (
              <EnlaceContado lugar={lugar.id} tipo="whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer" className={clasesBoton("whatsapp", "normal", "min-w-0 flex-1 gap-1.5! px-2!")}>
                <IconoConversacion />
                WhatsApp
              </EnlaceContado>
            )}
            {conRuta && (
              <EnlaceContado lugar={lugar.id} tipo="route" href={comoLlegar} target="_blank" rel="noopener noreferrer" className={clasesBoton("secundario", "normal", "min-w-0 flex-1 gap-1.5! px-2!")}>
                <IconoUbicacion />
                Cómo llegar
              </EnlaceContado>
            )}
            {/* Fase 24: también Guardar y Compartir a mano (solo íconos, con su nombre para el lector de pantalla) */}
            {lugar.id &&
              (usuario ? (
                <BotonGuardar lugar={lugar.id} ruta={ruta} guardado={guardado} compacto />
              ) : (
                <Link href={`/entrar?siguiente=${encodeURIComponent(ruta)}`} aria-label="Guardar en tus lugares" className={clasesBoton("secundario", "normal", "w-12 flex-none px-0!")}>
                  <IconoCorazon />
                </Link>
              ))}
            <BotonCompartir titulo={`${lugar.nombre} · Mi Lindo Ecuador`} texto={`Mira ${lugar.nombre} en Mi Lindo Ecuador`} compacto />
          </div>

          <aside aria-labelledby="t-info" className="grid gap-4 rounded-xl border border-linea bg-papel-alto p-6 [grid-area:info]">
            <h2 id="t-info" className="m-0 text-lg leading-6 font-semibold">
              Información
            </h2>
            <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[15px] leading-[22px]">
              {/* Versión 13: perfil del guía turístico */}
              {lugar.guia && lugar.guia.idiomas.length > 0 && (
                <>
                  <dt className="text-rio-suave">Idiomas</dt>
                  <dd className="m-0">{enFrase(lugar.guia.idiomas)}</dd>
                </>
              )}
              {lugar.guia && lugar.guia.especialidades.length > 0 && (
                <>
                  <dt className="text-rio-suave">Recorridos</dt>
                  <dd className="m-0">{lugar.guia.especialidades.join(" · ")}</dd>
                </>
              )}
              {lugar.guia?.zonas && (
                <>
                  <dt className="text-rio-suave">Zonas</dt>
                  <dd className="m-0">{lugar.guia.zonas}</dd>
                </>
              )}
              {lugar.guia && (
                <>
                  <dt className="text-rio-suave">Credencial</dt>
                  <dd className="m-0">
                    {lugar.acreditado ? (
                      <>
                        Revisada por Mi Lindo Ecuador en el{" "}
                        <a href={CATASTRO_MINTUR} target="_blank" rel="noopener noreferrer" className="font-semibold text-celeste-tinta underline underline-offset-2">
                          catastro del Ministerio de Turismo ↗
                        </a>
                      </>
                    ) : (
                      <span className="text-rio-suave">Todavía sin revisar. Pídele su credencial de guía antes de contratarlo.</span>
                    )}
                  </dd>
                </>
              )}
              {(lugar.horarioDias || lugar.horario) && (
                <>
                  <dt className="text-rio-suave">Horario</dt>
                  <dd className="m-0">
                    {lugar.horarioDias && (
                      <ul className="m-0 grid list-none gap-0.5 p-0">
                        {resumenHorario(lugar.horarioDias).map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    )}
                    {lugar.horario && <span className={lugar.horarioDias ? "mt-1 block text-rio-suave" : undefined}>{lugar.horario}</span>}
                  </dd>
                </>
              )}
              {lugar.direccion && (
                <>
                  <dt className="text-rio-suave">Dirección</dt>
                  <dd className="m-0">{lugar.direccion}</dd>
                </>
              )}
              <dt className="text-rio-suave">Sector</dt>
              <dd className="m-0">{lugar.sector}</dd>
              {lugar.ubicacion && (
                <>
                  <dt className="text-rio-suave">Ruta</dt>
                  <dd className="m-0">
                    <EnlaceContado lugar={lugar.id} tipo="route" href={enlaceRutaGoogle(lugar.ubicacion)} target="_blank" rel="noopener noreferrer">
                      Google Maps
                    </EnlaceContado>
                    {" · "}
                    <EnlaceContado lugar={lugar.id} tipo="route" href={enlaceRutaWaze(lugar.ubicacion)} target="_blank" rel="noopener noreferrer">
                      Waze
                    </EnlaceContado>
                  </dd>
                </>
              )}
              {precio ? (
                <>
                  <dt className="text-rio-suave">Precio</dt>
                  <dd className="m-0">
                    {precio[0]} (precio {precio[1]})
                  </dd>
                </>
              ) : (
                lugar.extra && (
                  <>
                    <dt className="text-rio-suave">Dato</dt>
                    <dd className="m-0">{lugar.extra}</dd>
                  </>
                )
              )}
              {lugar.whatsapp && whatsapp && (
                <>
                  <dt className="text-rio-suave">WhatsApp</dt>
                  <dd className="m-0">{mostrarWhatsApp(lugar.whatsapp)}</dd>
                </>
              )}
            </dl>
            {lugar.enlaces && <RedesLugar enlaces={lugar.enlaces} nombre={lugar.nombre} titulo={lugar.guia ? "Mis redes y mi página" : "Síguenos"} />}
            {whatsapp && (
              // En celular ya está arriba; aquí solo en escritorio (la envoltura evita el choque con inline-flex)
              <span className="hidden min-[900px]:contents">
                <EnlaceContado lugar={lugar.id} tipo="whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer" className={clasesBoton("whatsapp")}>
                  <IconoConversacion />
                  Escribir por WhatsApp
                </EnlaceContado>
              </span>
            )}
            {esNegocio && (
              <p className="m-0 text-sm leading-5 text-rio-suave">
                ¿Este es tu negocio? <Link href="/negocios/planes">Pide destacarlo</Link>
              </p>
            )}
            {lugar.id &&
              (usuario ? (
                <ReportarLugar lugar={lugar.id} ruta={ruta} nombre={lugar.nombre} />
              ) : (
                <Link href={`/entrar?siguiente=${encodeURIComponent(ruta)}`} className="justify-self-start text-[13px] leading-5 text-rio-suave">
                  ¿Algo está mal? Entra para reportar este lugar
                </Link>
              ))}
          </aside>

          <div className="grid min-w-0 gap-8 [grid-area:resto]">
            {lugar.video && (
              <section aria-labelledby="t-video" className="grid gap-3">
                <h2 id="t-video" className="m-0 font-rotulo text-xl leading-[26px] font-normal md:text-2xl md:leading-[30px]">
                  Video
                </h2>
                <VideoFicha lugar={lugar.id} nombre={lugar.nombre} {...lugar.video} />
                {lugar.id &&
                  (usuario ? (
                    <ReportarLugar lugar={lugar.id} ruta={ruta} nombre={lugar.nombre} objetivo="video" />
                  ) : (
                    <Link href={`/entrar?siguiente=${encodeURIComponent(ruta)}`} className="justify-self-start text-[13px] leading-5 text-rio-suave">
                      ¿El video no es apropiado? Entra para reportarlo
                    </Link>
                  ))}
              </section>
            )}
            {recorridos.length > 0 && (
              <section aria-labelledby="t-recorridos" className="grid gap-4">
                <h2 id="t-recorridos" className="m-0 font-rotulo text-xl leading-[26px] font-normal md:text-2xl md:leading-[30px]">
                  Sus recorridos
                </h2>
                <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
                  {recorridos.map((rc) => (
                    <li key={rc.id} className="relative grid gap-2 rounded-xl border border-linea bg-papel-alto p-4">
                      <h3 className="m-0 text-lg leading-6 font-semibold">
                        <Link href={`${ruta}/recorridos/${rc.id}`} className="text-celeste-tinta underline underline-offset-2 after:absolute after:inset-0">
                          {rc.nombre}
                        </Link>
                      </h3>
                      <p className="m-0 text-sm leading-5 text-rio-suave">
                        {textoDuracion(rc.duracion)} · {textoPrecio(rc.precio)} · {rc.paradas.length} paradas
                      </p>
                      <p className="m-0 line-clamp-2 text-[15px] leading-[22px]">{rc.paradas.map((x) => x.nombre).join(" → ")}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {lugar.platos && lugar.platos.length > 0 && (
              <section aria-labelledby="t-pedir" className="grid gap-3">
                <h2 id="t-pedir" className="m-0 font-rotulo text-xl leading-[26px] font-normal md:text-2xl md:leading-[30px]">
                  {tituloPlatos(categoria.slug)}
                </h2>
                <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3">
                  {lugar.platos.map((p) => (
                    <li key={p.nombre} className="flex items-baseline justify-between gap-3 rounded-xl border border-linea bg-papel-alto px-4 py-3">
                      <span className="text-[17px] leading-6 font-semibold">{p.nombre}</span>
                      {p.precio !== null && <span className="flex-none text-[17px] leading-6 text-celeste-tinta">{textoPrecioPlato(p.precio)}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="t-hist" className="grid gap-3">
              <h2 id="t-hist" className="m-0 font-rotulo text-xl leading-[26px] font-normal md:text-2xl md:leading-[30px]">
                {lugar.guia ? "Sobre el guía" : "La historia"}
              </h2>
              <p className="m-0 max-w-[62ch] font-historia text-lg leading-[30px]">{lugar.descripcion}</p>
            </section>
            <Resenas
              resenas={lugar.resenas}
              promedio={lugar.promedio}
              cantidad={lugar.cantidad}
              ejemplo={lugar.ejemplo}
              accion={
                !usuario && (
                  <Link href={`/entrar?siguiente=${encodeURIComponent(ruta)}`} className={clasesBoton("secundario", "chico")}>
                    Entra para escribir una reseña
                  </Link>
                )
              }
              reportar={lugar.id ? { ruta, usuarioId: usuario?.id ?? null } : undefined}
              formulario={usuario && lugar.id && <FormResena key={miResena ? "editar" : "nueva"} lugar={lugar.id} ruta={ruta} actual={miResena} />}
            />
          </div>
        </div>
      </main>
      <Pie />
    </>
  );
}
