# タダヘヤ 物件収集・自動掲載管理システム

不動産業者間サイト（ATBB・ITANDI BB）から賃貸物件を収集・正規化し、掲載文を生成して
ジモティーへの投稿・更新・停止までを一元管理する管理画面（SaaS デモ）です。

> **重要 — デモ環境について**
> 本リポジトリの外部連携（ATBB・ITANDI BB・ジモティー）は **すべて模擬（モック）実装** です。
> 実際の外部サイトへのアクセス・スクレイピング・投稿は一切行いません。
> 画面上の「投稿済み」は **模擬ジモティーへの投稿** を意味し、掲載IDは `DEMO-JMT-…` 形式で表示されます。
> 実サービスと連携する場合は、各社が正式に提供する API など **許諾された方法のみ** で
> アダプターを実装してください（[docs/architecture.md](docs/architecture.md#外部連携の差し替え)）。

---

## 主な機能

| 機能 | 概要 |
| --- | --- |
| 物件収集 | ATBB / ITANDI BB の模擬アダプターから取得し、共通形式に正規化して保存（住所・金額・間取り・設備・和暦などの表記ゆれを統一） |
| 重複検知 | 管理番号・住所＋部屋番号・建物名＋階＋間取り等でスコアリング。**不確実な一致は自動統合せず**、重複確認画面で判断 |
| 掲載文生成 | AI プロバイダーの抽象化（既定は決定的なテンプレート生成、Claude にも切替可）。生成文は物件情報との整合性を検証し、根拠のない表現を排除 |
| 投稿 | 投稿前チェック・楽観ロック・冪等キーにより **重複投稿を防止**。手順ごとの結果を表示 |
| 変更検知・更新 | 賃料・管理費・設備などの変更を検知し「更新待ち」に。ワンクリック（または自動）で掲載に反映 |
| 募集状況の監視 | **1回見つからないだけでは募集終了にしない**。明示的な「募集終了」表示や連続未検出回数（設定可能）で判定し、停止タスクを作成 |
| 投稿テンプレート | 変数（`{{rent}}` 等）・条件ブロック・セクション順序・ライブプレビュー |
| 自動化 | 収集・変更検知・重複検知・監視・生成・投稿・更新・停止・エラー再試行を個別にスケジュール設定（BullMQ / Redis、または内蔵実行） |
| ログ・エラー管理 | 処理履歴・ジョブ履歴・監査ログ、再試行可能なエラーの再実行 |
| セキュリティ | Auth.js（ログイン）、bcrypt、Zod 入力検証、権限（管理者 / 運用担当 / 閲覧）、レート制限、監査ログ、ログの秘密情報マスキング |

画面（左メニュー）: ダッシュボード／物件一覧／物件取得管理／投稿管理／自動化設定／投稿テンプレート／処理履歴・ログ／エラー管理／システム設定

## 技術構成

Next.js 16（App Router）・React 19・TypeScript・Tailwind CSS v4・Prisma 7（PostgreSQL）・Auth.js v5・BullMQ（Redis）・Zod・Recharts・Vitest・Playwright

詳細は [docs/architecture.md](docs/architecture.md)、API は [docs/api.md](docs/api.md) を参照してください。

---

## クイックスタート（Docker 不要・ローカル開発）

必要なもの: Node.js 22 以上（開発・Docker イメージは 26 を使用）

```bash
npm install
cp .env.example .env           # AUTH_SECRET を `openssl rand -base64 32` の値に変更

# 1) PostgreSQL を起動（別ターミナルで起動したままにする）
npm run db:local               # 組み込み PostgreSQL（ポート 5433）。tadaheya_dev / _test / _e2e を作成

# 2) マイグレーションとデモデータ投入
npm run db:deploy
npm run db:seed                # 模擬プラットフォーム78件・取得済み物件63件と過去14日分の処理履歴を生成

# 3) 起動
npm run dev                    # http://localhost:3000
```

Redis を使わない場合（`REDIS_URL` が空）は、Web プロセス内でジョブとスケジューラーが動作します。
既存の PostgreSQL を使う場合は `.env` の `DATABASE_URL` / `TEST_DATABASE_URL` を書き換え、`npm run db:local` は不要です。

### 初期アカウント（デモ）

| 権限 | メールアドレス | パスワード | できること |
| --- | --- | --- | --- |
| 管理者 | admin@tadaheya.jp | Tadaheya!2026 | すべての操作・システム設定・ユーザー管理・監査ログ・自動化設定の変更 |
| 運用担当 | operator@tadaheya.jp | Operator!2026 | 物件取得・生成・投稿・更新・停止・重複判断・エラー再試行・テンプレート編集 |
| 閲覧 | viewer@tadaheya.jp | Viewer!2026 | 閲覧のみ（操作ボタンは無効化され、API も拒否） |

管理者のメール・パスワードは `.env` の `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` で変更できます。
**本番運用前に必ずすべての初期パスワードを変更してください**（システム設定 → ユーザー管理）。

---

## デモの操作手順（業務フロー）

すべて画面操作のみで確認できます（運用担当者または管理者でログイン）。

1. **物件取得管理** →「ATBBから取得」— ジョブの進捗と結果（新規・更新・重複候補の件数）が表示されます
2. 同じく「ITANDI BBから取得」— 両サイトに掲載された同一物件は **重複候補** として「重複確認」タブに表示されます
3. **物件一覧** で未投稿・募集中の物件を開き、「掲載文を生成」→ テンプレートを選んで「生成する」
4. 「掲載プレビューを表示」でジモティー風のプレビューを確認（「投稿詳細・編集」でタイトル・本文・画像も編集可能）
5. 「投稿する」→ 確認ダイアログで「投稿を実行」— 手順ごとの結果と **模擬掲載ID（DEMO-JMT-…）** が表示されます
6. 物件詳細の「取得元データを変更（デモ）」で賃料を変更（模擬 ATBB/ITANDI 側のデータを書き換える操作です）
7. **物件取得管理** で再取得 — 賃料の変更が検知され、物件は新賃料に、掲載は「更新待ち」になります（価格変更履歴タブにも記録）
8. 物件詳細で「掲載を更新する」— 新しい賃料で掲載文が更新されます
9. 再度「取得元データを変更（デモ）」で掲載状態を「募集終了」に変更
10. **物件取得管理 → 募集状況の監視** で「募集状況の監視を実行」— 募集終了が検知され、掲載は「停止待ち」に
11. 「停止処理を実行」— 掲載は「停止済み」になり、物件詳細では募集終了・停止済みと表示されます

その他: **自動化設定** で各処理の有効・無効・実行間隔を変更、**エラー管理** で失敗した処理を再試行、
**システム設定 → デモ** で「次の N 回の投稿を失敗させる」を設定するとエラー処理と再試行を確認できます。

---

## テスト

```bash
npm run test:unit         # 単体テスト（正規化・重複スコア・監視ルール・テンプレート・事実確認・ログマスキング等）
npm run test:integration  # DB・サービス・API テスト（TEST_DATABASE_URL の *_test DB を初期化して使用）
npm test                  # 上記すべて
npm run test:e2e          # E2E（Playwright）: *_e2e DB を初期化・シード → 本番ビルドを起動 → 業務フロー全体を画面操作で検証
npm run lint              # 型チェック
```

- テスト用データベースは名前が `_test` / `_e2e` で終わる場合のみ初期化されます（誤って開発・本番 DB を消さないための保護）。
- 初回の E2E 実行前に `npx playwright install chromium` が必要です。
- 起動済みのサーバーに対して E2E を実行する場合: `E2E_BASE_URL=http://localhost:3000 npx playwright test`

---

## Vercel へのデプロイ

Vercel（Hobby プラン可）＋ Neon（PostgreSQL）でのデプロイ手順は [docs/deploy-vercel.md](docs/deploy-vercel.md) を参照してください。
Vercel 上ではジョブはサーバーレス実行（レスポンス後に同じ関数内で実行）となり、定期実行は `/api/cron/tick`（`CRON_SECRET` で認証）から行います。

## 本番デプロイ（VPS・Docker Compose）

構成: `db`（PostgreSQL 18）・`redis`（Redis 8）・`migrate`（マイグレーション・初期データ、起動時に1回）・`app`（Next.js）・`worker`（BullMQ ワーカー＋スケジューラー）

```bash
git clone <repository> tadaheya && cd tadaheya
cp .env.example .env
#   必ず変更: AUTH_SECRET / POSTGRES_PASSWORD / SEED_ADMIN_PASSWORD
#   本番で実データのみ使う場合: SEED_DEMO=false
docker compose up -d --build
docker compose logs -f app worker
```

- アプリは既定で `127.0.0.1:3000` のみで待ち受けます。Nginx / Caddy などのリバースプロキシで HTTPS 終端してください（`AUTH_TRUST_HOST=true`）。
- ヘルスチェック: `GET /api/health`（認証不要・DB 接続とジョブ実行方式のみ返却）
- 更新: `git pull && docker compose up -d --build`（`migrate` が未適用のマイグレーションを適用します）
- バックアップ: `./scripts/backup.sh`（`backups/` に gzip 圧縮、既定で14日より古いものを削除）。cron 例: `0 3 * * * cd /opt/tadaheya && ./scripts/backup.sh`
- 復元: `gunzip -c backups/<file>.sql.gz | docker compose exec -T db psql -U tadaheya -d tadaheya`

Caddy の例:

```
admin.example.jp {
  reverse_proxy 127.0.0.1:3000
}
```

### 本番運用のチェックリスト

- [ ] `AUTH_SECRET`・DB パスワード・初期ユーザーのパスワードを変更した
- [ ] `.env` をリポジトリに含めていない（`.gitignore` 済み）
- [ ] HTTPS（リバースプロキシ）経由でのみ公開している
- [ ] バックアップを定期実行している
- [ ] `INTEGRATION_MODE=demo` のまま運用する場合、利用者に「模擬投稿」であることを周知している
- [ ] 外部サービスと連携する場合、正式な API・利用許諾を得たうえでアダプターを実装した

---

## Claude（AI）による掲載文生成

`.env` で `AI_PROVIDER=anthropic` と `ANTHROPIC_API_KEY` を設定し、システム設定 → 文章生成 でプロバイダーを「Claude」に切り替えます。
生成文は物件情報との整合性チェック（賃料・徒歩分数・間取り・面積・根拠のない表現など）を通過した場合のみ採用され、
違反があればテンプレート生成に自動で切り替わります（処理履歴に警告が残ります）。

## ディレクトリ構成

```
src/app/(dashboard)/   画面（App Router）
src/app/api/           API ルート（認証・権限・Zod 検証・レート制限は src/lib/api.ts の apiRoute で共通化）
src/server/            業務ロジック（collection / normalization / duplicates / content / publishing / monitoring / changes / jobs / logging …）
src/server/sources/    取得元アダプター（PropertySourceAdapter・模擬 ATBB / ITANDI）
src/server/publishing/ 投稿アダプター（JimotyPublisher・模擬ジモティー）
src/components/        UI コンポーネント
prisma/                スキーマ・マイグレーション・シード
scripts/               ワーカー・ローカル DB・テスト DB・バックアップ
tests/                 unit / integration / api / e2e
docs/                  アーキテクチャ・API ドキュメント
```
