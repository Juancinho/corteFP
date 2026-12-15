#!/usr/bin/env python3
"""Ingesta idempotente del histórico oficial de Illes Balears.

Fuente oficial (consultada 2026-12-15):
  https://www.caib.es/sites/fp/ca/cercador_notes_de_tall
  CSV servido por la propia página:
  https://www.caib.es/sites/fp/ca/archivopub.do?ctrl=MCRST12786ZI559684&id=559684

El CSV publica las notas de tall 2024-2025 y 2025-2026 por centro, estudio,
vía de acceso, turno y régimen (General = presencial; Intensiu = dual). Solo se
ingiere como histórico el curso anterior (2024-2025); el curso 2025-2026 se
usa para verificar el empalme con los registros actuales y no se duplica.
Una celda vacía de 2024-2025 significa, según la propia página oficial, que no
hubo aspirantes por esa vía: se registra como estado «sin_solicitudes», nunca
como nota 0 ni 5.

Uso: python scripts/historico/ingest_baleares.py
"""
from __future__ import annotations

import csv
import io
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "historico" / "baleares_notas.csv"
OUT = ROOT / "data" / "historico" / "baleares.json"
CSV_URL = "https://www.caib.es/sites/fp/ca/archivopub.do?ctrl=MCRST12786ZI559684&id=559684"
PAGE_URL = "https://www.caib.es/sites/fp/ca/cercador_notes_de_tall"
FECHA_CONSULTA = "2026-12-15"
CURSO_HISTORICO = "2024-2025"

# Nombres oficiales en catalán → título en castellano que usan los registros actuales.
ESTUDIOS = {
    "Tècnic Superior en Disseny i moblament": "Diseño y Amueblamiento",
    "Tècnic Superior en manteniment aeromecànic d'avions amb motor de turbina": "Mantenimiento Aeromecánico de Aviones con Motor de Turbina",
    "Tècnic en Activitats comercials": "Actividades Comerciales",
    "Tècnic en Aprofitament i conservació del medi natural": "Aprovechamiento y Conservación del Medio Natural",
    "Tècnic en Atenció a persones en situació de dependència": "Atención a Personas en Situación de Dependencia",
    "Tècnic en Carrosseria": "Carrocería",
    "Tècnic en Construcció": "Construcción",
    "Tècnic en Cuina i gastronomia": "Cocina y Gastronomía",
    "Tècnic en Cures auxiliars d'infermeria": "Cuidados Auxiliares de Enfermería",
    "Tècnic en Electromecànica de vehicles automòbils": "Electromecánica de Vehículos Automóviles",
    "Tècnic en Emergències i protecció civil": "Emergencias y Protección Civil",
    "Tècnic en Emergències sanitàries": "Emergencias Sanitarias",
    "Tècnic en Estètica i bellesa": "Estética y Belleza",
    "Tècnic en Farmàcia i parafarmàcia": "Farmacia y Parafarmacia",
    "Tècnic en Forneria, rebosteria i confiteria": "Panadería, Repostería y Confitería",
    "Tècnic en Fusteria i moble": "Carpintería y Mueble",
    "Tècnic en Gestió administrativa": "Gestión Administrativa",
    "Tècnic en Guia en el medi natural i de temps lliure": "Guía en el Medio Natural y de Tiempo Libre",
    "Tècnic en Impressió gràfica": "Impresión Gráfica",
    "Tècnic en Instal·lacions de producció de calor": "Instalaciones de Producción de Calor",
    "Tècnic en Instal·lacions de telecomunicacions": "Instalaciones de Telecomunicaciones",
    "Tècnic en Instal·lacions elèctriques i automàtiques": "Instalaciones Eléctricas y Automáticas",
    "Tècnic en Instal·lacions frigorífiques i de climatització": "Instalaciones Frigoríficas y de Climatización",
    "Tècnic en Jardineria i floristeria": "Jardinería y Floristería",
    "Tècnic en Manteniment d'embarcacions d'esbarjo": "Mantenimiento de Embarcaciones de Recreo",
    "Tècnic en Manteniment electromecànic": "Mantenimiento Electromecánico",
    "Tècnic en Manteniment i control de la maquinària de vaixells i embarcacions": "Mantenimiento y Control de la Maquinaria de Buques y Embarcaciones",
    "Tècnic en Navegació i pesca de litoral": "Navegación y Pesca de Litoral",
    "Tècnic en Obres d'interior, decoració i rehabilitació": "Obras de Interior, Decoración y Rehabilitación",
    "Tècnic en Olis d'oliva i vi": "Aceites de Oliva y Vinos",
    "Tècnic en Perruqueria i cosmètica capil·lar": "Peluquería y Cosmética Capilar",
    "Tècnic en Preimpressió digital": "Preimpresión Digital",
    "Tècnic en Producció agropecuària": "Producción Agropecuaria",
    "Tècnic en Seguretat": "Seguridad",
    "Tècnic en Serveis en restauració": "Servicios en Restauración",
    "Tècnic en Sistemes microinformàtics i xarxes": "Sistemas Microinformáticos y Redes",
    "Tècnic en Vídeo disc-jockey i so": "Vídeo, Disc-Jockey y Sonido",
    "Tècnic superior en Administració de sistemes informàtics en xarxa": "Administración de Sistemas Informáticos en Red",
    "Tècnic superior en Administració i finances": "Administración y Finanzas",
    "Tècnic superior en Agències de viatges i gestió d'esdeveniments": "Agencias de Viajes y Gestión de Eventos",
    "Tècnic superior en Anatomia patològica i citodiagnòstic": "Anatomía Patológica y Citodiagnóstico",
    "Tècnic superior en Animació sociocultural i turística": "Animación Sociocultural y Turística",
    "Tècnic superior en Assessoria d'imatge personal i corporativa": "Asesoría de Imagen Personal y Corporativa",
    "Tècnic superior en Assistència a la direcció": "Asistencia a la Dirección",
    "Tècnic superior en Automatització i robòtica industrial": "Automatización y Robótica Industrial",
    "Tècnic superior en Automoció": "Automoción",
    "Tècnic superior en Comerç internacional": "Comercio Internacional",
    "Tècnic superior en Condicionament físic": "Acondicionamiento Físico",
    "Tècnic superior en Desenvolupament d'aplicacions Web": "Desarrollo de Aplicaciones Web",
    "Tècnic superior en Desenvolupament d'aplicacions multiplataforma": "Desarrollo de Aplicaciones Multiplataforma",
    "Tècnic superior en Dietètica": "Dietética",
    "Tècnic superior en Direcció de cuina": "Dirección de Cocina",
    "Tècnic superior en Direcció de serveis en restauració": "Dirección de Servicios de Restauración",
    "Tècnic superior en Disseny i edició de publicacions impreses i multimèdia": "Diseño y Edición de Publicaciones Impresas y Multimedia",
    "Tècnic superior en Educació infantil": "Educación Infantil",
    "Tècnic superior en Eficiència energètica i energia solar tèrmica": "Eficiencia Energética y Energía Solar Térmica",
    "Tècnic superior en Electromedicina clínica": "Electromedicina Clínica",
    "Tècnic superior en Energies renovables": "Energías Renovables",
    "Tècnic superior en Ensenyament i animació socioesportiva": "Enseñanza y Animación Sociodeportiva",
    "Tècnic superior en Estilisme i direcció de perruqueria": "Estilismo y Dirección de Peluquería",
    "Tècnic superior en Gestió d'allotjaments turístics": "Gestión de Alojamientos Turísticos",
    "Tècnic superior en Gestió de vendes i espais comercials": "Gestión de Ventas y Espacios Comerciales",
    "Tècnic superior en Gestió forestal i del medi natural": "Gestión Forestal y del Medio Natural",
    "Tècnic superior en Guia, informació i assistències turístiques": "Guía, Información y Asistencias Turísticas",
    "Tècnic superior en Higiene bucodental": "Higiene Bucodental",
    "Tècnic superior en Il·luminació, captació i tractament d'imatge": "Iluminación, Captación y Tratamiento de la Imagen",
    "Tècnic superior en Imatge per al diagnòstic i medicina nuclear": "Imagen para el Diagnóstico y Medicina Nuclear",
    "Tècnic superior en Integració social": "Integración Social",
    "Tècnic superior en Laboratori clínic i biomèdic": "Laboratorio Clínico y Biomédico",
    "Tècnic superior en Laboratori d'anàlisi i de control de qualitat": "Laboratorio de Análisis y de Control de Calidad",
    "Tècnic superior en Manteniment d'instal·lacions tèrmiques i de fluids": "Mantenimiento de Instalaciones Térmicas y de Fluidos",
    "Tècnic superior en Manteniment electrònic": "Mantenimiento Electrónico",
    "Tècnic superior en Mediació comunicativa": "Mediación Comunicativa",
    "Tècnic superior en Màrqueting i publicitat": "Marketing y Publicidad",
    "Tècnic superior en Organització del manteniment de maquinària de vaixells i embarcacions": "Organización del Mantenimiento de Maquinaria de Buques y Embarcaciones",
    "Tècnic superior en Paisatgisme i medi rural": "Paisajismo y Medio Rural",
    "Tècnic superior en Prevenció en riscos professionals": "Prevención de Riesgos Profesionales",
    "Tècnic superior en Projectes d'edificació": "Proyectos de Edificación",
    "Tècnic superior en Promoció de la igualtat de gènere": "Promoción de Igualdad de Género",
    "Tècnic superior en Pròtesis dentals": "Prótesis Dentales",
    "Tècnic superior en Realització de projectes d'audiovisuals i espectacles": "Realización de Proyectos Audiovisuales y Espectáculos",
    "Tècnic superior en Sistemes de telecomunicacions i informàtics": "Sistemas de Telecomunicaciones e Informáticos",
    "Tècnic superior en Sistemes electrotècnics i automatitzats": "Sistemas Electrotécnicos y Automatizados",
    "Tècnic superior en Transport i logística": "Transporte y Logística",
    "Tècnic superior en Transport marítim i pesca d'altura": "Transporte Marítimo y Pesca de Altura",
    "Tècnic superior en Vitivinicultura": "Vitivinicultura",
}

# Centros cuyo nombre en el CSV difiere del usado en los registros actuales.
CENTROS = {
    "CC ADEMA Formación Profesional": "CC ADEMA, ESCUELA DENTAL DE MALLORCA",
    "Colegio CIDE": "CC CENTRO INTERNACIONAL DE EDUCACIÓN (CIDE)",
    "Colegio Nuestra Señora de Montesión": "CC NUESTRA SEÑORA DE MONTESIÓN-PALMA",
    "Colegio Santa Mónica": "CC SANTA MÓNICA",
    "Colegio la Purísima": "CC LA PURÍSIMA",
    "Col·legi Jesús Maria": "CC JESÚS MARÍA",
    "Col·legi Sant Alfons": "CC SANT ALFONS",
    "Col·legi Sant Antoni Abat": "CC SANT ANTONI ABAT",
    "Col·legi Sant Francesc": "CC SANT FRANCESC",
    "ETB Felipe Moreno": "CC CENTRE PRIVAT DE FORMACIÓ PROFESSIONAL ESPECÍFICA MENORCA ETB FELIPE MORENO",
    "IES Arxiduc Lluís Savador": "IES ARXIDUC LLUÍS SALVADOR",
    "IES Capdpera": "IES CAPDEPERA",
    "IES Josep Marí Quadrado": "IES JOSEP MARIA QUADRADO",
    "La Salle": "CC LA SALLE",
}


def norm(text: str) -> str:
    text = unicodedata.normalize("NFD", str(text))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()
    return text


def base_ciclo(nombre: str) -> str:
    return re.sub(r"\s*\((intensiva|temporalización especial)\)$", "", nombre).strip()


def parse_nota(raw: str) -> float | None:
    raw = (raw or "").strip().replace(",", ".")
    if not raw:
        return None
    try:
        valor = round(float(raw), 2)
    except ValueError:
        return None
    return valor if 0 <= valor <= 10 else None


def descargar_csv() -> bytes:
    if CACHE.exists() and CACHE.stat().st_size > 1000:
        return CACHE.read_bytes()
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(
        CSV_URL,
        headers={"User-Agent": "Mozilla/5.0 (compatible; CorteFP-dataset/1.0; proyecto educativo)"},
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = resp.read()
    if len(data) < 1000:
        raise RuntimeError("Descarga CSV de Baleares vacía o inesperada")
    CACHE.write_bytes(data)
    return data


def main() -> int:
    raw = descargar_csv().decode("windows-1252")
    rows = [r for r in csv.DictReader(io.StringIO(raw), delimiter=";") if r.get("NOMCENTRE")]

    dataset_actual = json.loads((ROOT / "data" / "ccaa" / "baleares.json").read_text(encoding="utf-8"))
    registros = dataset_actual["registros"]

    # Índice de registros actuales por clave exacta (centro, ciclo base, turno, modalidad, vía).
    actuales: dict[tuple[str, str, str, str, str, str], dict] = {}
    for reg in registros:
        especial = "temporalización especial" in reg["ciclo"]["nombre"].lower()
        turno_clave = "especial" if especial else reg["ciclo"]["turno"]
        clave = (
            norm(CENTROS.get(reg["centro"]["nombre"], reg["centro"]["nombre"])),
            norm(base_ciclo(reg["ciclo"]["nombre"])),
            turno_clave,
            reg["ciclo"]["modalidad"],
            reg["admision"]["viaAcceso"],
        )
        actuales.setdefault(clave, reg)

    # Índice oficial: nos quedamos con la fila de la vía que coincide con la de los registros.
    oficial: dict[tuple[str, str, str, str, str, str], dict] = {}
    for row in rows:
        estudio = ESTUDIOS.get(row["NOMESTUDIS"])
        if not estudio:
            continue
        turno = {
            "Matí": "manana",
            "Horabaixa": "tarde",
            "Temporalització especial": "especial",
        }.get(row["TORN"])
        modalidad = {"General": "presencial", "Intensiu": "dual"}.get(row["RÈGIM"])
        via = None
        if row["NIVELL"] == "GM" and row["NOMNOTA"] == "Mitjana 3r i 4t ESO":
            via = "ESO"
        elif row["NIVELL"] == "GS" and row["NOMNOTA"] == "Mitjana BATXILLER":
            via = "Bachillerato"
        if not turno or not modalidad or not via:
            continue
        clave = (norm(row["NOMCENTRE"]), norm(estudio), turno, modalidad, via)
        if clave in oficial and oficial[clave] is not row:
            raise RuntimeError(f"Clave oficial duplicada en Baleares: {clave}")
        oficial[clave] = row

    series: list[dict] = []
    verificado_25_26 = 0
    discrepancias_25_26: list[str] = []
    sin_dato_24_25 = 0

    for clave, row in sorted(oficial.items()):
        reg = actuales.get(clave)
        if not reg:
            continue
        nota_24_25 = parse_nota(row["NOTA TALL 24-25"])
        # Verificación con el curso actual (no se guarda como histórico).
        nota_25_26 = parse_nota(row["Notes 25-26"])
        actual = reg["admision"]["notaCorte"]
        if nota_25_26 is not None and actual is not None and abs(nota_25_26 - actual) < 0.005:
            verificado_25_26 += 1
        elif nota_25_26 is not None and actual is not None:
            discrepancias_25_26.append(
                f"{reg['centro']['nombre']} · {reg['ciclo']['nombre']} · {reg['ciclo']['turno']} · {reg['admision']['viaAcceso']}: "
                f"oficial 25-26={nota_25_26} vs registro actual={actual}"
            )
        if nota_24_25 is None:
            sin_dato_24_25 += 1
            punto = {
                "curso": CURSO_HISTORICO,
                "notaCorte": None,
                "escalaMaxima": 10,
                "estado": "sin_solicitudes",
            }
        else:
            punto = {
                "curso": CURSO_HISTORICO,
                "notaCorte": nota_24_25,
                "escalaMaxima": 10,
                "estado": "con_corte",
            }
        punto["fuente"] = {
            "nombre": "Govern de les Illes Balears · Cercador de notes de tall",
            "url": CSV_URL,
            "fechaActualizacion": FECHA_CONSULTA,
        }
        series.append(
            {
                "id": f"baleares:{reg['centro']['codigoCentro']}:{reg['ciclo']['codigoCiclo']}:{reg['ciclo']['modalidad']}:{reg['ciclo']['turno']}:{reg['admision']['viaAcceso']}",
                "centroCodigo": reg["centro"]["codigoCentro"],
                "centroNombre": reg["centro"]["nombre"],
                "cicloCodigo": reg["ciclo"]["codigoCiclo"],
                "cicloNombre": reg["ciclo"]["nombre"],
                "grado": reg["ciclo"]["grado"],
                "modalidad": reg["ciclo"]["modalidad"],
                "turno": reg["ciclo"]["turno"],
                "viaAcceso": reg["admision"]["viaAcceso"],
                "adjudicacion": reg["admision"]["adjudicacion"],
                "granularidad": "via",
                "puntos": [punto],
            }
        )

    # Deduplicar por id (si dos registros actuales comparten clave, la serie sirve para ambos).
    unicos: dict[str, dict] = {}
    for s in series:
        unicos.setdefault(s["id"], s)

    dataset = {
        "schemaVersion": 1,
        "comunidadId": "baleares",
        "isSampleData": False,
        "fechaRecopilacion": FECHA_CONSULTA,
        "fuenteGeneral": {
            "nombre": "Govern de les Illes Balears · Cercador de notes de tall",
            "url": PAGE_URL,
            "fechaActualizacion": FECHA_CONSULTA,
        },
        "series": sorted(unicos.values(), key=lambda s: s["id"]),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    cubiertos = 0
    for r in registros:
        especial = "temporalización especial" in r["ciclo"]["nombre"].lower()
        clave_actual = (
            norm(CENTROS.get(r["centro"]["nombre"], r["centro"]["nombre"])),
            norm(base_ciclo(r["ciclo"]["nombre"])),
            "especial" if especial else r["ciclo"]["turno"],
            r["ciclo"]["modalidad"],
            r["admision"]["viaAcceso"],
        )
        if clave_actual in oficial:
            cubiertos += 1
    print(f"Baleares: {len(dataset['series'])} series, {sum(len(s['puntos']) for s in dataset['series'])} puntos")
    print(f"  registros actuales cubiertos: {cubiertos}/{len(registros)}")
    print(f"  verificación 25-26 oficial vs registro: {verificado_25_26} coinciden, {len(discrepancias_25_26)} discrepancias")
    for d in discrepancias_25_26:
        print("   -", d)
    print(f"  puntos 24-25 sin solicitudes (celda vacía): {sin_dato_24_25}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
