import { lazy, Suspense } from 'react';
import { ErrorBoundaryMfe } from './error-boundary-mfe'; 

const RemoteApp = lazy(() => 
  import('tasksMfe/App').then((module) => ({ default: module.App }))
);

export function TasksMfe() {
  return (
    <ErrorBoundaryMfe mfeName="Tasks">
      <Suspense fallback={
          <div className="p-6 text-sm text-muted">
            Carregando tarefas...
          </div>
        }>
        <RemoteApp />
      </Suspense>
    </ErrorBoundaryMfe>
  );
}
