// Probe 6: states/categories/transitions, and the generic field-domain
// resolvers on real metadata (field definition → picklist → form layout →
// cascade manifest). Nothing here names a specific field.
import {
  CASCADE_MANIFEST_PROPERTY,
  controlsByField,
  resolveFieldDomain,
  type AdoFieldDefinition,
  type CascadeManifest,
  type FieldDomain,
  type FormControlInfo,
  type FormLayout,
  type ProbeResult,
} from '@vcrm-sync/shared';
import { API, type AdoRest } from './adoRest';
import { StepLog } from './runner';

interface State {
  name: string;
  category: string;
}
interface TypeField {
  referenceName: string;
  name: string;
  allowedValues?: string[];
}
interface ProjectProperty {
  name: string;
  value: unknown;
}

export interface ProcessProbeInput {
  ado: AdoRest;
  workItemType: string;
  /** Optional: an existing item to dry-run the Removed transition on (validateOnly, nothing is saved). */
  workItemId?: number;
}

export interface ProcessProbeOutput {
  result: ProbeResult;
  domains: FieldDomain[];
  removedState?: string;
}

const enc = encodeURIComponent;

export async function readProjectProperties(ado: AdoRest, keys?: string[]): Promise<ProjectProperty[]> {
  const project = await ado.get<{ id: string }>(`_apis/projects/${enc(ado.project)}?api-version=${API}`);
  const q = keys ? `&keys=${enc(keys.join(','))}` : '';
  const props = await ado.get<{ value: ProjectProperty[] }>(`_apis/projects/${project.id}/properties?api-version=7.0-preview.1${q}`);
  return props.value ?? [];
}

export function parseManifest(value: unknown): CascadeManifest | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    return JSON.parse(value) as CascadeManifest;
  } catch {
    return null;
  }
}

export async function runProcessProbe(input: ProcessProbeInput): Promise<ProcessProbeOutput> {
  const { ado, workItemType } = input;
  const log = new StepLog();
  const wit = enc(workItemType);

  const states = await log.step(
    'states and categories',
    () => ado.get<{ value: State[] }>(`{project}/_apis/wit/workitemtypes/${wit}/states?api-version=${API}`).then((r) => r.value),
    (s) => s.map((x) => `${x.name} [${x.category}]`).join(', '),
  );
  const removed = states?.find((s) => s.category === 'Removed');
  log.record('a state in the Removed category exists', Boolean(removed), removed ? `"${removed.name}"` : 'none: Removed rows would be blocked');

  await log.step(
    'transitions are exposed',
    () => ado.get<{ transitions?: Record<string, { to: string }[]> }>(`{project}/_apis/wit/workitemtypes/${wit}?api-version=${API}`),
    (t) => {
      if (!t.transitions) return 'no transitions property on this server';
      const into = Object.entries(t.transitions)
        .filter(([, to]) => removed && to.some((x) => x.to === removed.name))
        .map(([from]) => from || '(new)');
      return `${Object.keys(t.transitions).length} from-states; can reach "${removed?.name ?? '-'}" from: ${into.join(', ') || 'none'}`;
    },
  );

  if (input.workItemId && removed) {
    await log.step(
      `validateOnly move of #${input.workItemId} to "${removed.name}" (not saved)`,
      () =>
        ado.send(
          'PATCH',
          `_apis/wit/workitems/${input.workItemId}?validateOnly=true&api-version=${API}`,
          [{ op: 'add', path: '/fields/System.State', value: removed.name }],
          'application/json-patch+json',
        ),
      () => 'server accepted the transition',
    );
  }

  const typeFields = await log.step(
    'work item type fields',
    () => ado.get<{ value: TypeField[] }>(`{project}/_apis/wit/workitemtypes/${wit}/fields?$expand=allowedValues&api-version=${API}`).then((r) => r.value),
    (f) => `${f.length} fields`,
  );

  // Form layout: only the processes API exposes it (inherited processes).
  let controls: Map<string, FormControlInfo> | null = null;
  const props = await log.step('project properties', () => readProjectProperties(ado), (p) => `${p.length} properties`);
  const processId = props?.find((p) => p.name === 'System.ProcessTemplateType')?.value as string | undefined;
  if (processId) {
    const proc = await log.step(
      'process model',
      () => ado.get<{ name: string; customizationType: string }>(`_apis/work/processes/${processId}?api-version=${API}`),
      (p) => `${p.name} · customizationType=${p.customizationType}`,
    );
    if (proc) {
      const witRef = await log.step(
        'process work item type',
        async () => {
          const r = await ado.get<{ value: { name: string; referenceName: string }[] }>(`_apis/work/processes/${processId}/workitemtypes?api-version=${API}`);
          const hit = r.value.find((w) => w.name.toLowerCase() === workItemType.toLowerCase());
          if (!hit) throw new Error(`"${workItemType}" not found in the process`);
          return hit.referenceName;
        },
        (ref) => ref,
      );
      if (witRef) {
        const layout = await log.step(
          'form layout readable',
          () => ado.get<FormLayout>(`_apis/work/processes/${processId}/workItemTypes/${enc(witRef)}/layout?api-version=${API}`),
          (l) => `${(l.pages ?? []).length} page(s)`,
        );
        if (layout) controls = controlsByField(layout);
      }
    }
  } else {
    log.record('process model', false, 'System.ProcessTemplateType missing: likely an XML process; layout unavailable, data probe fallback applies');
  }

  const manifestProp = await log.step(
    `cascade manifest (${CASCADE_MANIFEST_PROPERTY})`,
    () => readProjectProperties(ado, [CASCADE_MANIFEST_PROPERTY]),
    (p) => (p.length ? 'present' : 'not set in this project'),
  );
  const manifest = parseManifest(manifestProp?.[0]?.value);

  // Resolve a domain for every field that has choices or a multivalue control.
  const domains: FieldDomain[] = [];
  for (const tf of typeFields ?? []) {
    const control = controls ? controls.get(tf.referenceName) ?? { multiValueControl: false } : null;
    const interesting = (tf.allowedValues?.length ?? 0) > 0 || control?.multiValueControl;
    if (!interesting) continue;
    const def = await log.step(`field definition · ${tf.referenceName}`, () =>
      ado.get<AdoFieldDefinition>(`_apis/wit/fields/${enc(tf.referenceName)}?api-version=${API}`),
    );
    if (!def) continue;
    let picklistItems = tf.allowedValues;
    if (def.picklistId) {
      const list = await log.step(`picklist · ${tf.referenceName}`, () =>
        ado.get<{ items: string[]; isSuggested: boolean }>(`_apis/work/processes/lists/${def.picklistId}?api-version=${API}`),
      );
      picklistItems = list?.items ?? picklistItems;
    }
    const domain = resolveFieldDomain({ field: def, picklistItems, control, manifest });
    domains.push(domain);
    log.record(
      `domain · ${tf.referenceName}`,
      true,
      `${domain.kind}${domain.serverEnforced ? ' (server-enforced)' : ' (NOT enforced by server)'} · ${domain.allowedValues?.length ?? 'any'} values` +
        `${domain.cascaded ? ' · cascaded' : ''}${domain.allowsCustomValues ? ' · custom allowed on form' : ''} · from ${domain.sources.join('+')}`,
    );
  }

  return {
    result: log.result('process', `${domains.length} choice/multi field(s) resolved; Removed state: ${removed?.name ?? 'none'}`, ['states and categories', 'work item type fields']),
    domains,
    removedState: removed?.name,
  };
}
