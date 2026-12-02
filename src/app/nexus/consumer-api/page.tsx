import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { consumerIdentityIntegration } from "@/lib/auth";
import { consumerEnabled } from "@/lib/nexus-consumer/runtime";
import { membershipsEnabled } from "@/lib/nexus-memberships/runtime";
import { currentNexusOperatorId } from "@/lib/nexus-operator-access";
import { ConsumerAdministration } from "./consumer-administration";

export const dynamic = "force-dynamic";

export default async function ConsumerApiPage() {
  if (!await currentNexusOperatorId(await headers())) redirect("/");

  const enabled = consumerEnabled();
  const identityReady = Boolean(consumerIdentityIntegration);
  const membershipsReady = membershipsEnabled();

  return <section className="panel admin-panel">
    <p className="eyebrow">IS · Nexus</p>
    <h1>Consumer API</h1>
    <section className="identity-box" aria-labelledby="consumer-runtime-status">
      <h2 id="consumer-runtime-status">Runtime status</h2>
      <ul>
        <li>Consumer API {enabled ? "enabled by configuration" : "disabled by configuration"}</li>
        <li>Identity credential integration {identityReady ? "configured" : "unavailable"}</li>
        <li>Tenant memberships {membershipsReady ? "enabled by configuration" : "disabled by configuration"}</li>
      </ul>
      <p className="muted">{enabled && identityReady && membershipsReady
        ? "Runtime configuration is present. Live authorization has yet to be verified here."
        : "The Consumer API is unavailable with the current configuration."}</p>
    </section>
    <ConsumerAdministration />
  </section>;
}
