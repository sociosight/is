const networkCodes = new Set([
  'EAI_AGAIN','ENOTFOUND','ETIMEDOUT','ECONNREFUSED','ECONNRESET','ENETUNREACH','EPIPE',
  'ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

const timeoutMessages = new Set([
  'timeout exceeded when trying to connect','Connection terminated due to connection timeout','Query read timeout',
]);

export function databaseFailure(error: unknown):{reason:string;databaseCode?:string}|undefined {
  let timedOut=false;
  for(let depth=0;depth<4&&error&&typeof error==='object';depth++){
    const {code,cause,message}=error as {code?:unknown;cause?:unknown;message?:unknown};
    if(typeof message==='string'&&timeoutMessages.has(message))timedOut=true;
    if(typeof code==='string'){
      if(code==='42501')return {reason:'database_permission_denied',databaseCode:code};
      if(['42P01','42703','3F000','42883'].includes(code))return {reason:'database_schema_failure',databaseCode:code};
      if(networkCodes.has(code)||/^08[A-Z0-9]{3}$/.test(code))return {reason:'database_connection_failure',databaseCode:code};
      if(/^(?:[0-9][0-9A-Z]|F0|HV|P0|XX)[A-Z0-9]{3}$/.test(code))return {reason:'database_failure',databaseCode:code};
    }
    error=cause;
  }
  return timedOut?{reason:'database_timeout'}:undefined;
}
