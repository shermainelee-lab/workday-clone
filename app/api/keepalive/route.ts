import { NextResponse } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

// Called once a day by a Vercel cron job (see vercel.json). It runs a trivial database query so a free Supabase project
// does not get paused for inactivity. It returns nothing about the data and needs no sign-in.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/keepalive`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    });
    return NextResponse.json({ ok: res.ok, status: res.status }, { status: res.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
