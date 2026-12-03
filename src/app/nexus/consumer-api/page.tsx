import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { currentVerifiedNexusOperatorId } from '@/lib/nexus-operator-access';
import { ConsumerAdministration } from './consumer-administration';

export const dynamic='force-dynamic';

export default async function ConsumerApiPage() {
  if(!await currentVerifiedNexusOperatorId(await headers()))redirect('/');
  return <section className="panel admin-panel">
    <h1>Consumer API</h1>
    <ConsumerAdministration />
  </section>;
}
