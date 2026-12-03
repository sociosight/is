import { ConsumerError } from "./service.ts";

type Comparison = "missing" | "match" | "different";
export interface ConsumerTransportDiagnostic {
  scheme: "https" | "http" | "other";
  authority: "public" | "direct_listener" | "unrecognized";
  host: Comparison;
  forwardedHost: Comparison;
  forwardedProto: Comparison;
  forwardedPort: Comparison;
  forwardedPresent: boolean;
}

type TransportRejectReason = "transport_url_scheme" | "transport_url_authority" | "transport_url_userinfo" |
  "transport_url_fragment" | "transport_host" | "transport_forwarded_host" | "transport_forwarded_proto" |
  "transport_forwarded_port";

export class ConsumerTransportError extends ConsumerError {
  readonly transport: ConsumerTransportDiagnostic;
  constructor(reason:TransportRejectReason,transport:ConsumerTransportDiagnostic) {
    super(401,"invalid_dpop_proof",reason);
    this.transport=transport;
  }
}

function configuredOrigin(value:string, kind:"public"|"listener"):URL {
  try {
    const url=new URL(value);
    if(url.protocol==="https:"&&url.origin===value&&!url.username&&!url.password)return url;
  } catch { /* Configuration errors get a fixed diagnostic and no URL. */ }
  throw new ConsumerError(503,"dependency_unavailable",`transport_${kind}_configuration`);
}

function comparison(value:string|null,expected:string):Comparison {
  return value===null?"missing":value===expected?"match":"different";
}

/** Managed HTTPS ingress may present the configured public URL. A direct HTTPS
 * listener may also use an explicitly configured bind origin. Host must match
 * the configured public authority. Proxy headers never select the DPoP URL.
 */
export function canonicalConsumerRequest(request:Request,publicOrigin:string,transportOrigin?:string):Request {
  const canonical=configuredOrigin(publicOrigin,"public");
  const listener=transportOrigin?configuredOrigin(transportOrigin,"listener"):canonical;
  const url=new URL(request.url);
  const scheme=url.protocol==="https:"?"https":url.protocol==="http:"?"http":"other";
  const authority=url.origin===canonical.origin?"public":url.origin===listener.origin?"direct_listener":"unrecognized";
  const transport:ConsumerTransportDiagnostic={
    scheme,authority,
    host:comparison(request.headers.get("host"),canonical.host),
    forwardedHost:comparison(request.headers.get("x-forwarded-host"),canonical.host),
    forwardedProto:comparison(request.headers.get("x-forwarded-proto"),"https"),
    forwardedPort:comparison(request.headers.get("x-forwarded-port"),canonical.port||"443"),
    forwardedPresent:request.headers.has("forwarded"),
  };
  const deny=(reason:TransportRejectReason):never=>{throw new ConsumerTransportError(reason,transport);};
  if(scheme!=="https")deny("transport_url_scheme");
  if(authority==="unrecognized")deny("transport_url_authority");
  if(url.username||url.password)deny("transport_url_userinfo");
  if(url.hash)deny("transport_url_fragment");
  // Exact strings reject lists, duplicates and alternate authorities. Matching
  // proxy metadata is redundant and never determines the DPoP target.
  if(transport.host!=="match")deny("transport_host");
  if(transport.forwardedHost==="different")deny("transport_forwarded_host");
  if(transport.forwardedProto==="different")deny("transport_forwarded_proto");
  if(transport.forwardedPort==="different")deny("transport_forwarded_port");
  url.protocol=canonical.protocol;
  url.host=canonical.host;
  url.port=canonical.port;
  // Preserve the existing path, query, method and body without resolving the
  // path as a relative URL, which could reinterpret // as an authority.
  const canonicalRequest=new Request(url,request);
  canonicalRequest.headers.delete("forwarded");
  return canonicalRequest;
}
