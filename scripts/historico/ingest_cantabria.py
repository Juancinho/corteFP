#!/usr/bin/env python3
"""Ingesta idempotente del histórico oficial de Cantabria.

Fuentes oficiales (consultadas 2026-12-15), enlazadas desde
https://www.educantabria.es/fp/notas-de-acceso:
  - Curso 2024-25 (PDF): https://educantabria.es/documents/d/educantabria/notas_de_acceso_24-25-pdf
  - Curso 2022-23 (XLSX): .../NOTAS+ACCESO_FP_2020_2023_COLUMNAS.xlsx
  - Curso 2021-22 (XLSX): .../FP_CORTExACCESO.xlsx
El PDF de 2023-24 solo publica intervalos («entre 5,01 y 5,5»), no notas
exactas por oferta: NO se ingiere.

Reglas de empalme:
  - 2024-25: el PDF separa columnas ESO/GB/PA-CA/OTROS (GM) y TÉCNICO/BACH/PA-CA/OTROS
    (GS); se toma ESO (GM) o BACH (GS) como la misma vía «ESO»/«Bachillerato» actual.
    El turno se toma de la anotación oficial «(tarde)» del centro; si no, mañana.
  - 2021-22 y 2022-23: el XLSX no trae turno. Se usa la columna «CUPO 1», que la
    leyenda oficial del propio libro define como «Graduado en ESO» (GM) /
    «Bachiller LOGSE/LOE» (GS), y solo se empalma cuando la oferta actual
    centro+ciclo tiene un único turno (sin ambigüedad).
  - Los valores «-» o vacíos se guardan como estado sin_datos_publicados, nunca como nota.

Uso: python scripts/historico/ingest_cantabria.py  (requiere PyMuPDF: pip install pymupdf)
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "historico"
OUT = ROOT / "data" / "historico" / "cantabria.json"
PAGE_URL = "https://www.educantabria.es/fp/notas-de-acceso"
FECHA_CONSULTA = "2026-12-15"
UA = "Mozilla/5.0 (compatible; CorteFP-dataset/1.0; proyecto educativo)"

FUENTES = {
    "2024-2025": {
        "file": "cantabria_2024_25.pdf",
        "url": "https://educantabria.es/documents/d/educantabria/notas_de_acceso_24-25-pdf",
        "nombre": "Gobierno de Cantabria · Notas de acceso FP 2024/25 (PDF)",
    },
    "2022-2023": {
        "file": "cantabria_2022_23.xlsx",
        "url": "https://educantabria.es/documents/39930/12161230/NOTAS+ACCESO_FP_2020_2023_COLUMNAS.xlsx/e3a34dc5-14bf-ff09-c92e-e88599555805?t=1673355269549",
        "nombre": "Gobierno de Cantabria · Notas de acceso FP 2022/23 (XLSX)",
    },
    "2021-2022": {
        "file": "cantabria_2021_22.xlsx",
        "url": "https://educantabria.es/documents/39930/12161190/FP_CORTExACCESO.xlsx/fb58cfa5-8040-25cf-c38f-270456ed3968?t=1673355029698",
        "nombre": "Gobierno de Cantabria · Notas de acceso FP 2021/22 (XLSX)",
    },
}

CENTRE_ALIAS = {
    "ACADEMIA CRESPO": "Centro Concertado Academia Crespo",
    "ANGELES CUSTODIOS": "Colegio Angeles Custodios",
    "CALASANZ": "Colegio Calasanz",
    "CEINMARK": "Centro de Estudios Ceinmark",
    "CENTRO DE CONDUCTORES VILLA": "Centro de Conductores Villa",
    "CENTRO INTEGRADO DE F.P. LA GRANJA": "CIFP La Granja",
    "CENTRO INTEGRADO DE F.P. Nº 1": "Centro Integrado de Formación Profesional Nº1",
    "CORAZON DE MARIA": "CFP Corazón de María",
    "DECROLY": "Decroly Dávila",
    "EQUIPO FORMACION Y EMPLEO": "Equipo Formación y Empleo",
    "FUNDACION LABORAL DE LA CONSTRUCCION": "Fundación Laboral de la Construcción",
    "HERNAN CORTES": "Escuela Técnico Profesional Hernán Cortés",
    "IES NTRA. SRA. DE LOS REMEDIOS": "IES Nuestra Señora de los Remedios",
    "MARIA AUXILIADORA": "Colegio María Auxiliadora",
    "PUENTE": "Centro Puente I",
    "PUENTE I": "Centro Puente I",
    "SAN JUAN BAUTISTA": "Colegio San Juan Bautista",
    "SANTISIMA VIRGEN DE VALVANUZ": "Colegio Santisima Virgen de Valvanuz",
    "TORREANAZ": "Colegio Torreánaz",
    "LOPEZ VICUÑA": "Centro de Formación Profesional López Vicuña",
    "IES JESUS DE MONASTERIO": "IES Jesús de Monasterio",
    "IES MARÍA TELO": "IES María Telo",
    "IES SANTA CRUZ": "IES Santa Cruz",
    "IES ZAPATON": "IES Zapatón",
    # Nombres del PDF 2024-25
    "CEI Centro Integrado de F.P. La Granja": "CIFP La Granja",
    "CEI Centro Integrado de F.P. Nº 1": "Centro Integrado de Formación Profesional Nº1",
    "CEI Centro Integrado de F.P. Puerto de La": "CIFP Puerto de Laredo",
    "CPR FP Fundación Laboral de la Construcc": "Fundación Laboral de la Construcción",
    "CPR FPE Academia Crespo": "Centro Concertado Academia Crespo",
    "CPR FPE Ceinmark": "Centro de Estudios Ceinmark",
    "CPR FPE Corazón de María": "CFP Corazón de María",
    "CPR FPE Decroly": "Decroly Dávila",
    "CPR FPE Equipo formación y empleo": "Equipo Formación y Empleo",
    "CPR FPE Hernán Cortés": "Escuela Técnico Profesional Hernán Cortés",
    "CPR FPE López Vicuña": "Centro de Formación Profesional López Vicuña",
    "CPR FPE Puente I": "Centro Puente I",
    "CPR INF-PRI-SEC Salesianos Santander María": "Colegio María Auxiliadora",
    "CPR INF-PRI-SEC San Juan Bautista": "Colegio San Juan Bautista",
    "CPR INF-PRI-SEC Torreanaz": "Colegio Torreánaz",
    "CPR INF-PRI-SEC Ángeles Custodios": "Colegio Angeles Custodios",
    "IES Dr.José Zapatero Domínguez": "IES José Zapatero Domínguez",
    "IES Manuel Gutiérrez Aragón": "IES Manuel Gutierrez Aragón",
    "IES Ntra.Sra.De los Remedios": "IES Nuestra Señora de los Remedios",
    "IES Ocho de marzo": "IES Ocho de Marzo",
}

CYCLE_ALIAS = {
    ("superior", "Dirección en servicios de restauración"): "Dirección de Servicios de Restauración",
    ("superior", "Dirección de servicios en restauración"): "Dirección de Servicios de Restauración",
    ("superior", "Sistemas de telecomunicación e informáticos"): "Sistemas de Telecomunicaciones e Informáticos",
    ("superior", "Animación 3D, juegos y entornos interactivos"): "Animaciones 3D, Juegos y Entornos Interactivos",
    ("superior", "Diseño fabricación mecánica"): "Diseño en Fabricación Mecánica",
    ("medio", "Guía del medio natural y de tiempo libre"): "Guía en el Medio Natural y de Tiempo Libre",
    ("superior", "Gestión alojamientos turísticos"): "Gestión de Alojamientos Turísticos",
    ("superior", "Guía, información y asistencia turísticas"): "Guía, Información y Asistencias Turísticas",
    ("medio", "Instalación y amueblamiento"): "Instalación y Amueblamiento",
    ("superior", "Mantenimiento de instalaciones térmicas y de fluídos"): "Mantenimiento de Instalaciones Térmicas y de Fluidos",
    ("superior", "Iluminación, captación y tratamiento de imagen"): "Iluminación, Captación y Tratamiento de la Imagen",
    ("superior", "Laboratorio de análisis y de control de calidad"): "Laboratorio de Análisis y de Control de Calidad",
}


def norm(text: str) -> str:
    text = unicodedata.normalize("NFD", str(text))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def descargar(entry: dict) -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    destino = CACHE / entry["file"]
    if destino.exists() and destino.stat().st_size > 1000:
        return destino
    req = urllib.request.Request(entry["url"], headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    if len(data) < 1000:
        raise RuntimeError(f"Descarga vacía: {entry['url']}")
    destino.write_bytes(data)
    return destino


def parse_num(raw) -> float | None:
    if raw is None:
        return None
    s = str(raw).strip().replace(",", ".")
    if s in ("", "-", "--", "NV"):
        return None
    try:
        v = round(float(s), 2)
    except ValueError:
        return None
    return v if 0 <= v <= 10 else None


def clean_cycle(name: str, grado: str) -> str:
    c = re.sub(r"\s*\(LOGSE\)\s*$", "", str(name)).strip()
    c = re.sub(r"^(T\.S\.|T\.)\s*", "", c)
    c = CYCLE_ALIAS.get((grado, c), c)
    return c


def parse_xlsx(path: Path) -> list[dict]:
    import openpyxl

    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    header = rows[0]
    resultado = []
    for row in rows[1:]:
        if not row or not row[1] or not row[3]:
            continue
        d = dict(zip(header, row))
        grado = "medio" if str(d.get("NIVEL")) == "CFGM" else "superior" if str(d.get("NIVEL")) == "CFGS" else None
        if not grado:
            continue
        cupo1 = d.get(header[4])
        resultado.append(
            {
                "grado": grado,
                "centro": str(d.get("CENTRO") or "").strip(),
                "ciclo": str(d.get("CICLO") or "").strip(),
                "cupo1": cupo1,
            }
        )
    return resultado


def parse_pdf_2024_25(path: Path) -> list[dict]:
    try:
        import fitz  # PyMuPDF
    except ImportError as exc:  # pragma: no cover
        raise SystemExit("Falta PyMuPDF para leer el PDF de Cantabria: pip install pymupdf") from exc

    doc = fitz.open(path)
    rows: list[dict] = []
    cols = None
    nivel = "medio"
    cur_cycle = None
    for pno, page in enumerate(doc):
        lns = defaultdict(list)
        for w in page.get_text("words"):
            x0, y0, x1, y1, txt = w[0], w[1], w[2], w[3], w[4]
            if y0 < 65 or y0 > 575:
                continue
            lns[round(y0 * 2) / 2].append((x0, x1, txt))
        merged: list[list] = []
        for y in sorted(lns):
            if merged and abs(y - merged[-1][0]) <= 4:
                merged[-1][1].extend(lns[y])
            else:
                merged.append([y, list(lns[y])])
        for _y, ws in merged:
            ws.sort()
            text = " ".join(t for _, _, t in ws)
            if "NOTAS DE ACCESO" in text:
                nivel = "medio" if "GRADO MEDIO" in text else "superior" if "GRADO SUPERIOR" in text else nivel
                cur_cycle = None
                continue
            if any(t in ("ESO", "BACH", "TÉCNICO") for _, _, t in ws) and any(t == "CENTRO" for _, _, t in ws):
                cols = {t: (x0 + x1) / 2 for x0, x1, t in ws if t not in ("CURSO", "CENTRO")}
                cur_cycle = None
                continue
            if not cols:
                continue
            left_cut = 335 if nivel == "superior" else 326
            left = [t for x0, x1, t in ws if (x0 + x1) / 2 < left_cut]
            centre = [t for x0, x1, t in ws if left_cut <= (x0 + x1) / 2 < 530]
            nums = [(x0, x1, t) for x0, x1, t in ws if (x0 + x1) / 2 >= 530]
            ltext = " ".join(left).strip()
            if ltext.startswith("F.P.G."):
                cur_cycle = {
                    "parts": [ltext],
                    "grado": "medio" if ltext.startswith("F.P.G.M") else "superior",
                }
            elif ltext and cur_cycle is not None:
                if not any(
                    ltext.startswith(z)
                    for z in (
                        "Dirección",
                        "Profesional",
                        "Página",
                        "CURSO",
                        "Teléfono",
                        "unidadtecnica",
                        "www.",
                        "Financiadas",
                        "y cofinanciadas",
                        "Escanea",
                        "¿Y ahora",
                        "qué...?",
                    )
                ):
                    cur_cycle["parts"].append(ltext)
            if centre and nums and cur_cycle is not None:
                vals = {}
                for x0, x1, t in nums:
                    cx = (x0 + x1) / 2
                    best = min(cols.items(), key=lambda kv: abs(kv[1] - cx))
                    if abs(best[1] - cx) < 45:
                        vals.setdefault(best[0], t)
                rows.append({"cycle_obj": cur_cycle, "centre": " ".join(centre).strip(), "vals": vals})
    for row in rows:
        cycle_obj = row.pop("cycle_obj")
        row["grado"] = cycle_obj["grado"]
        c = " ".join(cycle_obj["parts"])
        c = re.sub(r"^F\.P\.G\.[MS]\.\s*\(", "", c).strip()
        if c.endswith(")"):
            c = c[:-1]
        c = re.sub(r"\s*\(LOGSE\)\s*$", "", c).strip()
        c = re.sub(r"\)\s*\(LOGSE$", "", c).strip()
        row["ciclo"] = c.strip()
    return rows


def main() -> int:
    paths = {curso: descargar(entry) for curso, entry in FUENTES.items()}

    dataset_actual = json.loads((ROOT / "data" / "ccaa" / "cantabria.json").read_text(encoding="utf-8"))
    registros = dataset_actual["registros"]
    cur_centres = {norm(r["centro"]["nombre"]): r["centro"]["nombre"] for r in registros}
    cur_cycles = {(r["ciclo"]["grado"], norm(r["ciclo"]["nombre"])): r["ciclo"]["nombre"] for r in registros}

    # Índice de ofertas actuales por grado + centro + ciclo.
    cur_by_offer: dict[tuple[str, str, str], list[dict]] = defaultdict(list)
    for r in registros:
        cur_by_offer[(r["ciclo"]["grado"], norm(r["centro"]["nombre"]), norm(r["ciclo"]["nombre"]))].append(r)

    # puntos[clave_registro][curso] = {notaCorte, estado, escalaMaxima, fuente}
    puntos: dict[str, dict[str, dict]] = defaultdict(dict)
    registros_por_clave: dict[str, dict] = {}
    desglose: dict[str, int] = defaultdict(int)

    def clave_actual(r: dict) -> str:
        return "|".join(
            [
                r["centro"]["codigoCentro"],
                r["ciclo"]["codigoCiclo"],
                r["ciclo"]["modalidad"],
                r["ciclo"]["turno"],
                r["admision"]["viaAcceso"],
                r["admision"]["adjudicacion"],
            ]
        )

    def anotar(reg: dict, curso: str, valor: float | None, estado_si_nulo: str) -> None:
        clave = clave_actual(reg)
        registros_por_clave[clave] = reg
        if valor is None:
            puntos[clave][curso] = {"notaCorte": None, "estado": estado_si_nulo, "escalaMaxima": 10}
        else:
            puntos[clave][curso] = {"notaCorte": valor, "estado": "con_corte", "escalaMaxima": 10}

    # 1) PDF 2024-25
    for row in parse_pdf_2024_25(paths["2024-2025"]):
        centro_raw = row["centre"]
        turno = "manana"
        if centro_raw.endswith(" (tarde)"):
            turno = "tarde"
            centro_raw = centro_raw[: -len(" (tarde)")]
        centro = CENTRE_ALIAS.get(centro_raw, centro_raw)
        grado = row["grado"]
        ciclo = clean_cycle(row["ciclo"], grado)
        col = "ESO" if grado == "medio" else "BACH"
        via = "ESO" if grado == "medio" else "Bachillerato"
        cands = [
            r
            for r in cur_by_offer.get((grado, norm(centro), norm(ciclo)), [])
            if r["ciclo"]["turno"] == turno and r["admision"]["viaAcceso"] == via
        ]
        if not cands:
            desglose["pdf_2024_25_sin_oferta_actual"] += 1
            continue
        valor = parse_num(row["vals"].get(col))
        for reg in cands:
            anotar(reg, "2024-2025", valor, "sin_datos_publicados")
        desglose["pdf_2024_25_emparejados"] += len(cands)

    # 2) XLSX 2022-23 y 2021-22 (CUPO 1; sin turno → solo oferta única actual)
    for curso in ("2022-2023", "2021-2022"):
        for row in parse_xlsx(paths[curso]):
            grado = row["grado"]
            centro = CENTRE_ALIAS.get(row["centro"], row["centro"])
            if norm(centro) not in cur_centres:
                centro = cur_centres.get(norm(centro), centro)
            ciclo = clean_cycle(row["ciclo"], grado)
            if (grado, norm(ciclo)) not in cur_cycles:
                desglose[f"xlsx_{curso}_ciclo_desconocido"] += 1
                continue
            cands = cur_by_offer.get((grado, norm(centro), norm(ciclo)), [])
            if len(cands) != 1:
                desglose[f"xlsx_{curso}_sin_oferta_unica"] += 1
                continue
            reg = cands[0]
            via_esperada = "ESO" if grado == "medio" else "Bachillerato"
            if reg["admision"]["viaAcceso"] != via_esperada:
                desglose[f"xlsx_{curso}_via_distinta"] += 1
                continue
            # No pisar un dato ya anotado por el PDF para el mismo curso.
            clave = clave_actual(reg)
            if curso in puntos[clave]:
                continue
            valor = parse_num(row["cupo1"])
            anotar(reg, curso, valor, "sin_datos_publicados")
            desglose[f"xlsx_{curso}_emparejados"] += 1

    series = []
    for clave, porcurso in sorted(puntos.items()):
        reg = registros_por_clave[clave]
        puntos_serie = []
        for curso in sorted(porcurso):
            fuente = FUENTES[curso]
            puntos_serie.append(
                {
                    "curso": curso,
                    **porcurso[curso],
                    "fuente": {
                        "nombre": fuente["nombre"],
                        "url": fuente["url"],
                        "fechaActualizacion": FECHA_CONSULTA,
                    },
                }
            )
        series.append(
            {
                "id": f"cantabria:{clave}",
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
                "puntos": puntos_serie,
            }
        )

    dataset = {
        "schemaVersion": 1,
        "comunidadId": "cantabria",
        "isSampleData": False,
        "fechaRecopilacion": FECHA_CONSULTA,
        "fuenteGeneral": {
            "nombre": "Gobierno de Cantabria · Notas de acceso FP",
            "url": PAGE_URL,
            "fechaActualizacion": FECHA_CONSULTA,
        },
        "series": series,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Cantabria: {len(series)} series, {sum(len(s['puntos']) for s in series)} puntos")
    for k in sorted(desglose):
        print(f"  {k}: {desglose[k]}")
    por_curso: dict[str, int] = defaultdict(int)
    for s in series:
        for p in s["puntos"]:
            por_curso[p["curso"]] += 1
    print("  puntos por curso:", dict(sorted(por_curso.items())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
