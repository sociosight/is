import { SchemaMismatchError } from '@better-auth/core/db/internal';
import { databaseFailure } from '../database-diagnostics.ts';

export function observeAuthSchemaCheck(context: Promise<{checkSchema?:()=>Promise<void>|undefined}>) {
  void context.then(async ctx=>{
    const start=performance.now();
    try { await ctx.checkSchema?.(); }
    catch(error){
      const diagnostic=error instanceof SchemaMismatchError
        ? {reason:'schema_mismatch',findingCount:error.findings.length}
        : databaseFailure(error)??{reason:'schema_inspection_failed',exceptionType:error instanceof TypeError?'TypeError':error instanceof RangeError?'RangeError':'Error'};
      console.error(JSON.stringify({event:'identity_schema_check_failed',durationMs:Math.round(performance.now()-start),...diagnostic}));
    }
  },error=>{
    const diagnostic=databaseFailure(error)??{reason:'auth_context_initialization_failed'};
    console.error(JSON.stringify({event:'identity_initialization_failed',...diagnostic}));
  });
}
