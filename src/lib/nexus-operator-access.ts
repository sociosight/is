import { auth } from "@/lib/auth";
import { pool } from "@/lib/database";

/** This permission is independent from IS platform administrator access. */
export async function currentNexusOperatorId(headers: Headers): Promise<string | null> {
  const session = await auth.api.getSession({ headers });
  if (!session?.user?.id) return null;
  const result = await pool.query(
    "SELECT 1 FROM nexus_operators WHERE user_id=$1", [session.user.id]
  );
  return result.rowCount === 1 ? session.user.id : null;
}

export async function verifiedNexusOperatorSession(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session?.user?.id) return null;
  const result = await pool.query(`SELECT 1 FROM nexus_operators o
    JOIN "user" u ON u.id=o.user_id AND u."emailVerified"
    JOIN "session" s ON s."userId"=u.id AND s.id=$2 AND s."expiresAt">clock_timestamp()
    WHERE o.user_id=$1`, [session.user.id, session.session.id]);
  return result.rowCount === 1 ? session : null;
}

export async function currentVerifiedNexusOperatorId(headers: Headers) {
  return (await verifiedNexusOperatorSession(headers))?.user.id ?? null;
}
