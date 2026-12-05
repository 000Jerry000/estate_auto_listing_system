# Vercel へのデプロイ（Hobby プラン・US リージョン）

構成: **Vercel**（Next.js・関数リージョン `iad1` = Washington, D.C.）＋ **Neon**（PostgreSQL・AWS us-east-1）

## Vercel 向けの動作の違い

| 項目 | Docker / VPS | Vercel |
| --- | --- | --- |
| ジョブ実行 | BullMQ ワーカー（または常駐プロセス内） | **サーバーレス実行**: API がジョブを登録し、レスポンス送信後に同じ関数内で実行（`after()`）。1回の実行は最大 300 秒（Hobby の上限） |
| 定期実行 | 30秒ごとのスケジューラー | **`/api/cron/tick`** の呼び出し時に、実行時刻を過ぎた自動化を実行。Vercel Cron（Hobby は1日1回）＋任意で外部 cron |
| マイグレーション | `migrate` サービス | 本番デプロイのビルド時に自動適用（`npm run vercel-build`） |
| DB 接続 | 直接接続 | Neon のプール接続（`DATABASE_URL`）。マイグレーションは直接接続（`DATABASE_URL_UNPOOLED`） |

実行方式は自動判定されます（`VERCEL=1` のとき serverless）。画面の「システム設定」「自動化設定」に「サーバーレス実行」と表示されます。

## 手順

1. **GitHub に push**（本番は既定ブランチ `main` からデプロイされます）
2. **Vercel でプロジェクトを作成**: Add New → Project → リポジトリを Import。
   環境変数に `AUTH_SECRET`（`openssl rand -base64 32`）、`CRON_SECRET`（`openssl rand -hex 32`）、`INTEGRATION_MODE=demo`、`AI_PROVIDER=mock` を追加して Deploy。
   ※ DB 未接続のため初回ビルドは `[migrate] DATABASE_URL is not set` で失敗します（想定どおり）。
3. **Neon を接続**: プロジェクト → Storage → Create Database → Neon → リージョン **US East (iad1 / us-east-1)**・プラン **Free** → プロジェクトに Connect（環境: Production・Preview・Development、プレフィックスなし）。
   `DATABASE_URL` と `DATABASE_URL_UNPOOLED` が自動で追加されます。
4. **Fluid compute が有効か確認**: Settings → Functions（新規プロジェクトは既定で有効。最大実行時間 300 秒）。
5. **再デプロイ**: Deployments → 最新のデプロイの「⋯」→ Redeploy。ビルドログに `All migrations have been successfully applied` が出れば成功。
6. **初期データの投入**（ローカル PC から1回だけ）:
   ```bash
   DATABASE_URL='<DATABASE_URL_UNPOOLED の値>' \
   SEED_ADMIN_EMAIL='admin@example.jp' SEED_ADMIN_PASSWORD='<強いパスワード>' \
   npm run db:seed
   ```
   約4,000回の DB 操作を行うため、回線や距離により数分〜十数分かかります。
7. **ログイン**: `https://<プロジェクト>.vercel.app` → 管理者でログインし、システム設定 → ユーザー管理 で運用担当・閲覧ユーザーのパスワードを変更（または無効化）。
8. **定期実行**: `vercel.json` の cron で毎日 03:00 JST（18:00 UTC）前後に `/api/cron/tick` が呼ばれます。
   より頻繁に自動化を動かす場合は外部 cron（例: cron-job.org）から 10〜15 分ごとに
   `GET https://<ドメイン>/api/cron/tick`、ヘッダー `Authorization: Bearer <CRON_SECRET>` で呼び出してください。

以降は `main` に push するたびに自動でデプロイ・マイグレーションされます。

## 注意事項

- **Hobby プランは個人・非商用利用向け**です。業務での本番運用は Pro プランを検討してください。
- Hobby の cron は1日1回のみ（それより頻繁な式はデプロイ時にエラー）で、実行時刻は ±59分の幅があります。
- 1回のジョブは 300 秒以内に終わる必要があります（デモデータ規模では数秒〜数十秒）。途中で打ち切られたジョブは1時間後に失敗扱いになります。
- 再試行の待ち時間が 2 分を超えるジョブ、取り残された待機中ジョブは、次の `/api/cron/tick` 呼び出しで再投入されます。
- レート制限は関数インスタンスごとのメモリで管理されるため、厳密な制限が必要な場合は Upstash Redis 等の共有ストアに置き換えてください。
- `CRON_SECRET` などの環境変数を変更した場合は、再デプロイ後に反映されます。
- プレビューデプロイではマイグレーションを実行しません（`MIGRATE_ON_BUILD=true` で実行）。Neon のプレビューブランチを使わない場合、プレビューも本番と同じ DB を参照します。

## トラブルシューティング

| 症状 | 対処 |
| --- | --- |
| ビルドが `DATABASE_URL is not set` で失敗 | 手順3で Neon を Production 環境に接続して再デプロイ |
| ログイン時に `MissingSecret` / サーバーエラー | `AUTH_SECRET` を設定して再デプロイ |
| ジョブが「待機中」のまま | 自動化設定から再実行するか、`/api/cron/tick` を呼び出す（2分以上経過した待機中ジョブを再投入） |
| 初期データ投入が途中で止まった | Neon の SQL Editor で `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` を実行 → `DATABASE_URL='<UNPOOLED>' npx prisma migrate deploy` → 手順6をやり直す |
| `/api/cron/tick` が 401 | `CRON_SECRET`（16文字以上）を設定して再デプロイ。外部 cron のヘッダーが `Bearer <値>` 形式か確認 |
