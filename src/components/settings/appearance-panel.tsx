"use client";

import { Moon, Sun } from "lucide-react";
import { useThemeVariant } from "@/components/providers/theme-variant";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AppearancePanel() {
  const { variant, setVariant } = useThemeVariant();
  const dim = variant === "dim";
  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>Dim mode is easier on the eyes after a late shift.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" aria-pressed={dim} onClick={() => setVariant(dim ? "default" : "dim")}>
          {dim ? <Sun aria-hidden /> : <Moon aria-hidden />}
          {dim ? "Turn off dim mode" : "Turn on dim mode"}
        </Button>
      </CardContent>
    </Card>
  );
}
