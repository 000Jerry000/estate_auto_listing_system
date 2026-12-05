"use client";
import { PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";

export function SourceTestButton({ code }: { code: string }) {
  const { run, isPending } = useAction();
  return (
    <Button variant="outline" size="sm" loading={isPending("test")} onClick={() => run("test", `/api/sources/${code}/test`)}>
      <PlugZap />
      接続テスト
    </Button>
  );
}
