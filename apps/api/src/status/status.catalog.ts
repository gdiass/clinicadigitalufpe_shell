export type PartName = 'frontend' | 'backend' | 'database' | 'service';
export type PartStatus = 'up' | 'down' | 'unknown';
export type ComponentStatus = 'operational' | 'degraded' | 'down' | 'unknown';

const MODULE_PARTS: PartName[] = ['frontend', 'backend', 'database'];

/** Componentes monitorados, na ordem de exibição. */
export const STATUS_COMPONENTS = [
  { id: 'keycloak', name: 'Autenticação (Keycloak)', parts: ['service'] as PartName[] },
  { id: 'portal', name: 'Portal', parts: MODULE_PARTS },
  { id: 'schedules', name: 'Agenda e fluxo', parts: MODULE_PARTS },
  { id: 'supplies', name: 'Estoque e insumos', parts: MODULE_PARTS },
  { id: 'bpa', name: 'Produção e BPA', parts: MODULE_PARTS },
  { id: 'analytics', name: 'Gestão e indicadores', parts: MODULE_PARTS },
  { id: 'records', name: 'Prontuário', parts: MODULE_PARTS },
  { id: 'templates', name: 'Fichas clínicas', parts: MODULE_PARTS },
  { id: 'telehealth', name: 'Telessaúde', parts: MODULE_PARTS },
  { id: 'tasks', name: 'Tarefas', parts: MODULE_PARTS },
] as const;

export type ComponentId = (typeof STATUS_COMPONENTS)[number]['id'];

/** Ids aceitos em STATUS_TARGETS (o Keycloak vem da config de auth). */
export const TARGET_IDS: ComponentId[] = STATUS_COMPONENTS.map((component) => component.id).filter(
  (id) => id !== 'keycloak',
);
