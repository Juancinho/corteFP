"use client";

import * as React from "react";
import { Check, Copy, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MAX_LISTA,
  codificarListaUrl,
} from "@/lib/lista-preferencias";
import type { PreferenciaItem } from "@/types/lista";

export interface CompartirListaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: PreferenciaItem[];
}

export function CompartirListaDialog({
  open,
  onOpenChange,
  items,
}: CompartirListaDialogProps) {
  const [copiado, setCopiado] = React.useState(false);
  const [mensaje, setMensaje] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const codificado = codificarListaUrl(items);
  const url =
    codificado && typeof window !== "undefined"
      ? `${window.location.origin}/mi-lista?l=${codificado}`
      : null;
  const puedeCompartir =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const cambiarOpen = (siguiente: boolean) => {
    if (!siguiente) {
      setCopiado(false);
      setMensaje(null);
    }
    onOpenChange(siguiente);
  };

  const copiar = async () => {
    if (!url) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiado(true);
        setMensaje("Enlace copiado");
        return;
      }
    } catch {
      // Sin permiso de portapapeles: caemos a la selección manual.
    }
    inputRef.current?.focus();
    inputRef.current?.select();
    setMensaje("Selecciona el enlace y cópialo.");
  };

  const compartir = async () => {
    if (!url) return;
    try {
      await navigator.share({
        title: "Mi lista de preferencias · CorteFP",
        text: "Te comparto mi lista de preferencias de FP ordenada por preferencia:",
        url,
      });
      setMensaje("Lista compartida");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMensaje("No se pudo abrir el menú de compartir. Copia el enlace.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={cambiarOpen}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="text-[19px] tracking-[-0.02em]">Compartir lista</DialogTitle>
          <DialogDescription className="leading-relaxed">
            Comparte estas {items.length} {items.length === 1 ? "preferencia" : "preferencias"} en
            orden. Quien abra el enlace verá la lista con los datos actuales y podrá añadirla a la
            suya; tu lista no se modifica.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="enlace-lista-compartir"
              className="text-[11.5px] font-medium text-[var(--ink-soft)]"
            >
              Enlace para compartir
            </label>
            <input
              ref={inputRef}
              id="enlace-lista-compartir"
              type="text"
              readOnly
              value={url ?? ""}
              onFocus={(event) => event.currentTarget.select()}
              autoComplete="off"
              spellCheck={false}
              className="h-11 w-full rounded-lg border border-input bg-[var(--surface-soft)] px-3 text-[12.5px] text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
            />
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              El enlace incluye solo las claves de tus {Math.min(items.length, MAX_LISTA)}{" "}
              preferencias. Tu nota no se incluye. Si alguna oferta deja de publicarse, el enlace
              seguirá funcionando para el resto.
            </p>
          </div>

          <div
            role="status"
            aria-live="polite"
            className="flex min-h-5 items-center gap-1.5 text-[12px] font-medium text-[var(--success)]"
          >
            {mensaje && (
              <>
                {copiado && <Check className="size-3.5" aria-hidden="true" />}
                {mensaje}
              </>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-start">
          {puedeCompartir && (
            <Button type="button" onClick={compartir} className="h-11 rounded-full px-5 text-[13px]">
              <Share2 className="size-4" aria-hidden="true" />
              Compartir…
            </Button>
          )}
          <Button
            type="button"
            variant={puedeCompartir ? "outline" : "default"}
            onClick={copiar}
            className="h-11 rounded-full px-5 text-[13px]"
          >
            {copiado ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copiado ? "Enlace copiado" : "Copiar enlace"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
