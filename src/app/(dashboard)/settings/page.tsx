import { ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoNotice, DescriptionList, EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { SettingsForm } from "@/components/settings/settings-form";
import { UserManagement } from "@/components/settings/user-management";
import { currentPermissions } from "@/lib/session";
import { getJobDriver } from "@/server/jobs/driver";
import { getAllSettings } from "@/server/settings/system-settings";
import { listUsers } from "@/server/users/service";

export const metadata = { title: "システム設定" };

export default async function SettingsPage() {
  const { isAdmin, user } = await currentPermissions();
  if (!isAdmin) {
    return (
      <>
        <PageHeader title="システム設定" />
        <Card>
          <EmptyState icon={<ShieldAlert />} title="この画面を表示する権限がありません" description="システム設定は管理者のみ変更できます。" />
        </Card>
      </>
    );
  }
  const [settings, users] = await Promise.all([getAllSettings(), listUsers()]);
  const hasAnthropicKey = !!process.env.ANTHROPIC_API_KEY;
  const mode = process.env.INTEGRATION_MODE ?? "demo";

  return (
    <>
      <PageHeader title="システム設定" description="監視ルール・投稿・文章生成・デモ動作・ユーザーを設定します。変更は監査ログに記録されます。" />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <SettingsForm
            anchor="monitoring"
            settingKey="monitoring"
            title="募集状況の監視ルール"
            description="1回見つからなかっただけで募集終了と判定しないよう、確認回数を設定します。"
            initial={settings.monitoring}
            fields={[
              { key: "explicitConfirmations", type: "number", label: "募集終了・成約の明示を確定するまでの確認回数", min: 1, max: 5, unit: "回", hint: "取得元が「募集終了」「成約済み」を明示した場合" },
              { key: "notFoundThreshold", type: "number", label: "「情報削除」と判定する連続未検出回数", min: 1, max: 10, unit: "回", hint: "物件詳細が取得できない（404 等）状態が続いた場合" },
              { key: "retryAttempts", type: "number", label: "判定不能時の再試行回数", min: 0, max: 5, unit: "回", hint: "通信エラー等で判定できない場合は状態を変更しません" },
              { key: "reopenWatchDays", type: "number", label: "募集再開の確認期間", min: 0, max: 90, unit: "日", hint: "募集終了後もこの期間は再開を確認します" },
              { key: "autoDeactivate", type: "switch", label: "募集終了を検知したら掲載停止を自動実行", hint: "OFF の場合は「停止待ち」で止まり、確認後に停止処理を実行します" },
            ]}
          />
          <SettingsForm
            anchor="publishing"
            settingKey="publishing"
            title="投稿"
            description="ジモティーへの投稿・更新の動作を設定します。"
            initial={settings.publishing}
            fields={[
              { key: "autoPublishDrafts", type: "switch", label: "定期投稿で未投稿の下書きも自動投稿する", hint: "OFF の場合、定期投稿は「投稿準備中」（投稿予約済み）の掲載のみ対象" },
              { key: "regenerateOnChange", type: "switch", label: "物件情報の変更時に掲載文を自動で再生成する" },
              { key: "autoUpdate", type: "switch", label: "変更を検知したら掲載の更新を自動実行する", hint: "OFF の場合は「更新待ち」で止まり、確認後に反映します" },
              { key: "maxImages", type: "number", label: "1掲載あたりの最大画像枚数", min: 1, max: 20, unit: "枚" },
            ]}
          />
          <SettingsForm
            anchor="ai"
            settingKey="ai"
            title="掲載文の生成"
            description="タイトル・説明文の生成方法を設定します。生成文は物件情報と照合し、一致しない表現がある場合はテンプレート生成に切り替えます。"
            initial={settings.ai}
            fields={[
              {
                key: "provider",
                type: "select",
                label: "生成方法",
                hint: hasAnthropicKey ? "Claude を選択すると、物件情報のみを入力として文章を生成します" : "Claude を使うには環境変数 ANTHROPIC_API_KEY を設定してください",
                options: [
                  { value: "mock", label: "テンプレート生成（AI不使用・決定的）" },
                  { value: "anthropic", label: "AI生成（Claude）", disabled: !hasAnthropicKey },
                ],
              },
              { key: "tone", type: "select", label: "文体", options: [{ value: "standard", label: "標準" }, { value: "friendly", label: "親しみやすい" }, { value: "formal", label: "丁寧・フォーマル" }] },
              { key: "maxTitleLength", type: "number", label: "タイトルの最大文字数", min: 20, max: 60, unit: "文字" },
            ]}
          />
        </div>
        <div className="space-y-4">
          <SettingsForm
            anchor="demo"
            settingKey="demo"
            title="デモ動作"
            description="模擬データソース・模擬ジモティーの動作を調整します（デモ環境のみ）。"
            initial={settings.demo}
            fields={[
              { key: "arrivalsPerCollection", type: "number", label: "1回の取得で追加される新着物件数（模擬）", min: 0, max: 30, unit: "件" },
              { key: "failNextPublishCount", type: "number", label: "次の投稿を模擬的に失敗させる回数", min: 0, max: 20, unit: "回", hint: "エラー管理・再試行の動作確認用（一時的な通信エラーとして失敗します）" },
              { key: "latencyMs", type: "number", label: "模擬APIの応答遅延", min: 0, max: 3000, unit: "ミリ秒" },
            ]}
          />
          <Card>
            <CardHeader>
              <CardTitle>連携・システム情報</CardTitle>
              <CardDescription>環境変数で設定される項目です（画面からは変更できません）。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <DescriptionList
                columns={1}
                items={[
                  { label: "連携モード（INTEGRATION_MODE）", value: mode === "demo" ? <Badge tone="amber">デモ（模擬連携）</Badge> : <Badge tone="blue">{mode}</Badge> },
                  { label: "物件取得元", value: "ATBB・ITANDI BB（模擬アダプター）" },
                  { label: "ジモティー投稿", value: "模擬ジモティー（実際の掲載は行いません）" },
                  { label: "ジョブ実行方式", value: { bullmq: "BullMQ / Redis（ワーカー）", serverless: "サーバーレス実行（Vercel・定期実行は /api/cron/tick）", inline: "アプリ内実行（REDIS_URL 未設定）" }[getJobDriver().name] },
                  { label: "Claude API キー", value: hasAnthropicKey ? "設定済み（値は表示しません）" : "未設定" },
                ]}
              />
              <DemoNotice>
                実際の ATBB・ITANDI BB・ジモティーとの連携は、各サービスが公式に提供または許可した方法（API・提携契約など）でのみ実装してください。スクレイピングやCAPTCHA回避などによる自動操作は行いません。
              </DemoNotice>
            </CardContent>
          </Card>
        </div>
      </div>
      <div className="mt-4">
        <UserManagement users={users.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null }))} currentUserId={user.id} />
      </div>
    </>
  );
}
