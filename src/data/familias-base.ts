import type { FAMILIAS_PROFESIONALES } from "@/types/fp-base";

export type FamiliaNombre = (typeof FAMILIAS_PROFESIONALES)[number];

export interface FamiliaBase {
  id: string;
  nombre: FamiliaNombre;
  color: string;
  /** Las 26 familias consolidadas; la 27.ª es la nueva familia de IA y Data. */
  consolidada: boolean;
}

/**
 * Datos base de las 27 familias profesionales, sin componentes de icono.
 * Se separan de `familias.ts` para que la navegación (presente en todas las
 * páginas) pueda listar las familias sin arrastrar los 28 iconos de Lucide
 * al chunk raíz del cliente.
 */
export const FAMILIAS_BASE: readonly FamiliaBase[] = [
  { id: "actividades-fisicas-deportivas", nombre: "Actividades Físicas y Deportivas", color: "#16a34a", consolidada: true },
  { id: "administracion-gestion", nombre: "Administración y Gestión", color: "#2563eb", consolidada: true },
  { id: "agraria", nombre: "Agraria", color: "#65a30d", consolidada: true },
  { id: "artes-graficas", nombre: "Artes Gráficas", color: "#db2777", consolidada: true },
  { id: "artes-artesanias", nombre: "Artes y Artesanías", color: "#c026d3", consolidada: true },
  { id: "comercio-marketing", nombre: "Comercio y Marketing", color: "#ea580c", consolidada: true },
  { id: "edificacion-obra-civil", nombre: "Edificación y Obra Civil", color: "#d97706", consolidada: true },
  { id: "electricidad-electronica", nombre: "Electricidad y Electrónica", color: "#eab308", consolidada: true },
  { id: "energia-agua", nombre: "Energía y Agua", color: "#0891b2", consolidada: true },
  { id: "fabricacion-mecanica", nombre: "Fabricación Mecánica", color: "#64748b", consolidada: true },
  { id: "hosteleria-turismo", nombre: "Hostelería y Turismo", color: "#e11d48", consolidada: true },
  { id: "imagen-personal", nombre: "Imagen Personal", color: "#ec4899", consolidada: true },
  { id: "imagen-sonido", nombre: "Imagen y Sonido", color: "#7c3aed", consolidada: true },
  { id: "industrias-alimentarias", nombre: "Industrias Alimentarias", color: "#ca8a04", consolidada: true },
  { id: "industrias-extractivas", nombre: "Industrias Extractivas", color: "#78716c", consolidada: true },
  { id: "informatica-comunicaciones", nombre: "Informática y Comunicaciones", color: "#4f46e5", consolidada: true },
  { id: "instalacion-mantenimiento", nombre: "Instalación y Mantenimiento", color: "#0d9488", consolidada: true },
  { id: "inteligencia-artificial-data", nombre: "Inteligencia Artificial y Data", color: "#9333ea", consolidada: false },
  { id: "madera-mueble-corcho", nombre: "Madera, Mueble y Corcho", color: "#92400e", consolidada: true },
  { id: "maritimo-pesquera", nombre: "Marítimo-Pesquera", color: "#0369a1", consolidada: true },
  { id: "quimica", nombre: "Química", color: "#0f766e", consolidada: true },
  { id: "sanidad", nombre: "Sanidad", color: "#dc2626", consolidada: true },
  { id: "seguridad-medio-ambiente", nombre: "Seguridad y Medio Ambiente", color: "#15803d", consolidada: true },
  {
    id: "servicios-socioculturales-comunidad",
    nombre: "Servicios Socioculturales y a la Comunidad",
    color: "#d97706",
    consolidada: true,
  },
  { id: "textil-confeccion-piel", nombre: "Textil, Confección y Piel", color: "#be185d", consolidada: true },
  {
    id: "transporte-mantenimiento-vehiculos",
    nombre: "Transporte y Mantenimiento de Vehículos",
    color: "#1d4ed8",
    consolidada: true,
  },
  { id: "vidrio-ceramica", nombre: "Vidrio y Cerámica", color: "#0e7490", consolidada: true },
];
