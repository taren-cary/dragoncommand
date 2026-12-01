"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AccountPanel() {
  const supabase = getSupabaseBrowserClient();
  const router = useRouter();

  const { data } = useQuery({
    queryKey: ["account"],
    queryFn: async () => {
      const [{ data: claims }, { data: settings, error }] = await Promise.all([
        supabase.auth.getClaims(),
        supabase.from("settings").select("timezone, wake_time, briefing_time").single(),
      ]);
      if (error) throw error;
      return { email: (claims?.claims.email as string | undefined) ?? "", settings };
    },
  });

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
        <CardDescription>
          {data ? (
            <>
              {data.email} · <span className="font-mono">{data.settings.timezone}</span>
            </>
          ) : (
            "Loading…"
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={signOut}>
          <LogOut aria-hidden />
          Log out
        </Button>
      </CardContent>
    </Card>
  );
}
