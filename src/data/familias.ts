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
import { FAMILIAS_BASE, type FamiliaBase } from "@/data/familias-base";
import { FAMILIA_EMERGENTE, FAMILIAS_PROFESIONALES } from "@/types/fp-base";
import type { FamiliaProfesional } from "@/types/fp";

export interface FamiliaMeta extends FamiliaBase {
  nombre: FamiliaProfesional;
  icono: LucideIcon;
}

const ICONO_POR_ID: Record<string, LucideIcon> = {
  "actividades-fisicas-deportivas": Dumbbell,
  "administracion-gestion": BriefcaseBusiness,
  agraria: Sprout,
  "artes-graficas": PenTool,
  "artes-artesanias": Palette,
  "comercio-marketing": ShoppingBag,
  "edificacion-obra-civil": HardHat,
  "electricidad-electronica": Zap,
  "energia-agua": Droplets,
  "fabricacion-mecanica": Cog,
  "hosteleria-turismo": UtensilsCrossed,
  "imagen-personal": Scissors,
  "imagen-sonido": Clapperboard,
  "industrias-alimentarias": Wheat,
  "industrias-extractivas": Pickaxe,
  "informatica-comunicaciones": Cpu,
  "instalacion-mantenimiento": Wrench,
  "inteligencia-artificial-data": BrainCircuit,
  "madera-mueble-corcho": TreePine,
  "maritimo-pesquera": Anchor,
  quimica: FlaskConical,
  sanidad: HeartPulse,
  "seguridad-medio-ambiente": ShieldCheck,
  "servicios-socioculturales-comunidad": HeartHandshake,
  "textil-confeccion-piel": Shirt,
  "transporte-mantenimiento-vehiculos": Car,
  "vidrio-ceramica": CupSoda,
};

export const FAMILIAS_META: readonly FamiliaMeta[] = FAMILIAS_BASE.map((familia) => ({
  ...familia,
  icono: ICONO_POR_ID[familia.id] ?? Building2,
}));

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
