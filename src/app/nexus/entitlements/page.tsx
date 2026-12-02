import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentNexusOperatorId } from "@/lib/nexus-operator-access";
import { EntitlementsManager } from "./manager";
export const dynamic="force-dynamic";
export default async function Page(){
  if(!await currentNexusOperatorId(await headers()))redirect("/");
  return <section className="panel admin-panel"><p className="eyebrow">IS · Nexus</p><h1>Application Access</h1>
    <p className="muted">Enable or disable tenant-level access to registered applications.</p>
    <EntitlementsManager /></section>;
}
