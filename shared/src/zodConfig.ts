// zod 4 compiles parsers with `new Function` when it can, probing for that
// first. Under the standalone web's Content-Security-Policy (no
// 'unsafe-eval') the probe fails safely but the browser still reports a
// violation, so the compiled path is switched off: same results, no eval.
import { z } from 'zod';

z.config({ jitless: true });
