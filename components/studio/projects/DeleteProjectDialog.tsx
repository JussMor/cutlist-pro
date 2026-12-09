"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { dangerButton, secondaryButton } from "./styles";

/** Deleting is permanent, so it always asks first. Cancel is the default focus. */
export function DeleteProjectDialog({
  projectName,
  onConfirm,
  onCancel,
}: {
  /** Name of the project to delete; null keeps the dialog closed. */
  projectName: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog
      open={projectName !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent
        data-testid="projects-delete-dialog"
        className="max-w-md gap-5 p-5 font-sans"
        // The page decides where focus goes next (row or list summary).
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <AlertDialogHeader className="gap-2">
          <AlertDialogTitle className="text-base">
            ¿Eliminar “{projectName}”?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-6 text-[#a8a39d]">
            Se borrará el diseño y su lista de corte. Esta acción no se puede
            deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col-reverse items-stretch sm:flex-row sm:items-center">
          <AlertDialogCancel
            data-testid="projects-delete-cancel"
            className={`${secondaryButton} h-auto text-sm`}
          >
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            data-testid="projects-delete-confirm"
            onClick={onConfirm}
            className={`${dangerButton} h-auto border-0 text-sm`}
          >
            Eliminar proyecto
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
