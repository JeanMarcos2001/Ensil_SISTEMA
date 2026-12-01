import { useEffect } from 'react';

/**
 * Pide al navegador que confirme antes de cerrar o recargar la ventana. Los navegadores muestran su propio aviso («¿Salir del sitio? Es posible que
 * no se guarden los cambios»): el texto no se puede cambiar. Se pide con `preventDefault` y un `returnValue` vacío, que es lo que todos exigen.
 */
export function warnBeforeUnload(e: { preventDefault: () => void; returnValue?: unknown }): void {
  e.preventDefault();
  e.returnValue = '';
}

/** Mientras `active` sea verdadero, cerrar o recargar la ventana del navegador pide confirmación (para no perder lo que se está registrando). */
export function useUnloadWarning(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [active]);
}
