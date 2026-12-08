"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[GLOBAL_ERROR]", {
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <html lang="es">
      <body className="min-h-screen flex items-center justify-center bg-neutral-50 text-neutral-900 p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-xl p-8 text-center shadow-sm space-y-4">
          <h1 className="text-2xl font-bold tracking-tight">
            Algo salió mal
          </h1>
          <p className="text-sm text-neutral-600">
            Ocurrió un error inesperado al cargar la aplicación. Puedes intentar
            nuevamente.
          </p>
          {error.digest && (
            <p className="text-xs font-mono text-neutral-400">
              Ref: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
