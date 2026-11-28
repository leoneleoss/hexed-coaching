'use client';

import { buttonClasses, Container } from '@/components/ui/primitives';

/** Límite de error: mensaje claro y opción de reintento, sin exponer detalles internos. */
export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Container className="py-24 text-center">
      <h1 className="text-2xl font-semibold">Algo salió mal / Something went wrong</h1>
      <p className="mt-3 text-mist">Inténtalo de nuevo en unos segundos. / Try again in a few seconds.</p>
      <button type="button" onClick={reset} className={buttonClasses('primary', 'mt-8')}>
        Reintentar / Try again
      </button>
    </Container>
  );
}
