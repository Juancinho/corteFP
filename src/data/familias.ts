import type { LucideIcon } from "lucide-react";
import {
  Anchor,
  BrainCircuit,
  BriefcaseBusiness,
  Building2,
  Car,
  Clapperboard,
  Cog,
  Cpu,
  CupSoda,
  Droplets,
  Dumbbell,
  FlaskConical,
  HardHat,
  HeartHandshake,
  HeartPulse,
  Palette,
  PenTool,
  Pickaxe,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sprout,
  TreePine,
  UtensilsCrossed,
  Wheat,
  Wrench,
  Zap,
} from "lucide-react";
import { FAMILIA_EMERGENTE, FAMILIAS_PROFESIONALES } from "@/types/fp-base";
import type { FamiliaProfesional } from "@/types/fp";

export interface FamiliaMeta {
  id: string;
  nombre: FamiliaProfesional;
  icono: LucideIcon;
  color: string;
  /** Las 26 familias consolidadas; la 27.ª es la nueva familia de IA y Data. */
  consolidada: boolean;
}

export const FAMILIAS_META: readonly FamiliaMeta[] = [
  {
    id: "actividades-fisicas-deportivas",
    nombre: "Actividades Físicas y Deportivas",
    icono: Dumbbell,
    color: "#16a34a",
    consolidada: true,
  },
  {
    id: "administracion-gestion",
    nombre: "Administración y Gestión",
    icono: BriefcaseBusiness,
    color: "#2563eb",
    consolidada: true,
  },
  {
    id: "agraria",
    nombre: "Agraria",
    icono: Sprout,
    color: "#65a30d",
    consolidada: true,
  },
  {
    id: "artes-graficas",
    nombre: "Artes Gráficas",
    icono: PenTool,
    color: "#db2777",
    consolidada: true,
  },
  {
    id: "artes-artesanias",
    nombre: "Artes y Artesanías",
    icono: Palette,
    color: "#c026d3",
    consolidada: true,
  },
  {
    id: "comercio-marketing",
    nombre: "Comercio y Marketing",
    icono: ShoppingBag,
    color: "#ea580c",
    consolidada: true,
  },
  {
    id: "edificacion-obra-civil",
    nombre: "Edificación y Obra Civil",
    icono: HardHat,
    color: "#d97706",
    consolidada: true,
  },
  {
    id: "electricidad-electronica",
    nombre: "Electricidad y Electrónica",
    icono: Zap,
    color: "#eab308",
    consolidada: true,
  },
  {
    id: "energia-agua",
    nombre: "Energía y Agua",
    icono: Droplets,
    color: "#0891b2",
    consolidada: true,
  },
  {
    id: "fabricacion-mecanica",
    nombre: "Fabricación Mecánica",
    icono: Cog,
    color: "#64748b",
    consolidada: true,
  },
  {
    id: "hosteleria-turismo",
    nombre: "Hostelería y Turismo",
    icono: UtensilsCrossed,
    color: "#e11d48",
    consolidada: true,
  },
  {
    id: "imagen-personal",
    nombre: "Imagen Personal",
    icono: Scissors,
    color: "#ec4899",
    consolidada: true,
  },
  {
    id: "imagen-sonido",
    nombre: "Imagen y Sonido",
    icono: Clapperboard,
    color: "#7c3aed",
    consolidada: true,
  },
  {
    id: "industrias-alimentarias",
    nombre: "Industrias Alimentarias",
    icono: Wheat,
    color: "#ca8a04",
    consolidada: true,
  },
  {
    id: "industrias-extractivas",
    nombre: "Industrias Extractivas",
    icono: Pickaxe,
    color: "#78716c",
    consolidada: true,
  },
  {
    id: "informatica-comunicaciones",
    nombre: "Informática y Comunicaciones",
    icono: Cpu,
    color: "#4f46e5",
    consolidada: true,
  },
  {
    id: "instalacion-mantenimiento",
    nombre: "Instalación y Mantenimiento",
    icono: Wrench,
    color: "#0d9488",
    consolidada: true,
  },
  {
    id: "inteligencia-artificial-data",
    nombre: "Inteligencia Artificial y Data",
    icono: BrainCircuit,
    color: "#9333ea",
    consolidada: false,
  },
  {
    id: "madera-mueble-corcho",
    nombre: "Madera, Mueble y Corcho",
    icono: TreePine,
    color: "#92400e",
    consolidada: true,
  },
  {
    id: "maritimo-pesquera",
    nombre: "Marítimo-Pesquera",
    icono: Anchor,
    color: "#0369a1",
    consolidada: true,
  },
  {
    id: "quimica",
    nombre: "Química",
    icono: FlaskConical,
    color: "#0f766e",
    consolidada: true,
  },
  {
    id: "sanidad",
    nombre: "Sanidad",
    icono: HeartPulse,
    color: "#dc2626",
    consolidada: true,
  },
  {
    id: "seguridad-medio-ambiente",
    nombre: "Seguridad y Medio Ambiente",
    icono: ShieldCheck,
    color: "#15803d",
    consolidada: true,
  },
  {
    id: "servicios-socioculturales-comunidad",
    nombre: "Servicios Socioculturales y a la Comunidad",
    icono: HeartHandshake,
    color: "#d97706",
    consolidada: true,
  },
  {
    id: "textil-confeccion-piel",
    nombre: "Textil, Confección y Piel",
    icono: Shirt,
    color: "#be185d",
    consolidada: true,
  },
  {
    id: "transporte-mantenimiento-vehiculos",
    nombre: "Transporte y Mantenimiento de Vehículos",
    icono: Car,
    color: "#1d4ed8",
    consolidada: true,
  },
  {
    id: "vidrio-ceramica",
    nombre: "Vidrio y Cerámica",
    icono: CupSoda,
    color: "#0e7490",
    consolidada: true,
  },
];

const metaByNombre = new Map(FAMILIAS_META.map((f) => [f.nombre, f]));

export function getFamiliaMeta(nombre: FamiliaProfesional): FamiliaMeta {
  const meta = metaByNombre.get(nombre);
  if (meta) return meta;
  return {
    id: "otras",
    nombre,
    icono: Building2,
    color: "#64748b",
    consolidada: true,
  };
}

export function getFamiliaBySlug(slug: string): FamiliaMeta | undefined {
  return FAMILIAS_META.find((f) => f.id === slug);
}

export const TOTAL_FAMILIAS_CONSOLIDADAS = FAMILIAS_META.filter((f) => f.consolidada).length;
export const FAMILIAS_OFICIALES_COUNT = FAMILIAS_PROFESIONALES.length;
export { FAMILIA_EMERGENTE };
