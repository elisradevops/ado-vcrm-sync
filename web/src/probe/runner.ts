import { verdictFromSteps, type ProbeResult, type ProbeStep, type ProbeVerdict } from '@vcrm-sync/shared';
import { describeError } from './adoRest';

/** Collects steps; a thrown step is recorded as failed instead of aborting the whole probe. */
export class StepLog {
  readonly steps: ProbeStep[] = [];

  async step<T>(name: string, run: () => Promise<T>, detail: (value: T) => string = () => 'ok'): Promise<T | undefined> {
    try {
      const value = await run();
      this.steps.push({ name, ok: true, detail: detail(value) });
      return value;
    } catch (err) {
      this.steps.push({ name, ok: false, detail: describeError(err) });
      return undefined;
    }
  }

  record(name: string, ok: boolean, detail: string): void {
    this.steps.push({ name, ok, detail });
  }

  result(id: string, summary: string, required: string[] = [], verdict?: ProbeVerdict): ProbeResult {
    return {
      id,
      verdict: verdict ?? verdictFromSteps(this.steps, required),
      summary,
      steps: this.steps,
      finishedAt: new Date().toISOString(),
    };
  }
}
