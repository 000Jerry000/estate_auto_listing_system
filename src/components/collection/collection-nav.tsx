import { SubNav } from "@/components/ui/misc";
import { prisma } from "@/lib/db";

export async function CollectionNav({ active }: { active: string }) {
  const [dups, review] = await Promise.all([
    prisma.duplicateCandidate.count({ where: { status: "PENDING" } }),
    prisma.property.count({ where: { recruitmentStatus: "UNDER_REVIEW", duplicateOfId: null } }),
  ]);
  return (
    <SubNav
      active={active}
      items={[
        { href: "/collection", label: "取得元・取得実行" },
        { href: "/collection/duplicates", label: "重複候補", count: dups },
        { href: "/collection/monitoring", label: "募集状況の監視", count: review },
        { href: "/collection/simulator", label: "取得元シミュレーター（デモ）" },
      ]}
    />
  );
}
