# アーキテクチャ

## 全体構成

```
┌──────────── ブラウザ（管理画面・日本語 UI） ────────────┐
└───────────────┬───────────────────────────────────────┘
                │ HTTPS（リバースプロキシ）
┌───────────────▼─────────────── app（Next.js 16） ───────────────┐
│ proxy.ts（未ログイン→/login、API→401）                           │
│ Server Components（画面）  ─┐                                    │
│ API ルート（apiRoute: 認証・権限・Zod・レート制限・エラー整形）─┤ │
│                             ▼                                    │
│                   src/server（業務ロジック）                     │
└──────────┬──────────────────────────┬────────────────────────────┘
           │ Prisma 7（adapter-pg）    │ enqueue（BullMQ）
┌──────────▼─────────┐      ┌──────────▼────────┐     ┌───────────────────────────┐
│ PostgreSQL         │◄─────┤ Redis（キュー）    │◄────┤ worker（BullMQ Worker      │
│ 業務データ・ジョブ │      └───────────────────┘     │ ＋DBスケジューラー）       │
│ 状態・ログ・監査   │◄────────────────────────────────┤ src/server を共有          │
└────────────────────┘                                  └───────────────────────────┘
```

- Redis 未設定時（開発・デモ）は **インラインドライバー** が Web プロセス内でジョブを実行し、`instrumentation.ts` がスケジューラーを起動します。
- Vercel 上では **サーバーレスドライバー** が `after()` でレスポンス送信後に同じ関数内でジョブを実行し、定期実行は `/api/cron/tick`（`CRON_SECRET` で認証）から行います（[deploy-vercel.md](deploy-vercel.md)）。
- ジョブの状態・進捗・結果は常に `AutomationJob` テーブルに保存されるため、ドライバーに関係なく画面からポーリングで確認できます。

## 業務フロー

```
収集（PropertySourceAdapter）
  └→ 正規化（normalization/normalize.ts）
      └→ 登録 / 変更比較（properties/ingest.ts, changes/compare.ts）
          ├→ 重複判定（duplicates/score.ts）→ 重複候補（管理者が統合 / 別物件を判断）
          └→ 変更あり → PropertyChange（PENDING）→ 掲載は「更新待ち」
掲載文生成（content/service.ts: プロバイダー → 事実確認 → テンプレート適用）
  └→ 投稿（publishing/service.ts → JimotyPublisher）
       └→ 更新 / 停止
募集状況の監視（monitoring/service.ts + rules.ts）
  └→ 募集終了等を確定 → 停止タスク（停止待ち）→ 停止実行（停止済み）
```

### 掲載のステータス遷移

```
DRAFT(未投稿) → PREPARING(投稿準備中) → PUBLISHING(投稿中) → PUBLISHED(投稿済み)
PUBLISHED → UPDATE_PENDING(更新待ち) → UPDATING(更新中) → PUBLISHED
PUBLISHED / UPDATE_PENDING → DEACTIVATE_PENDING(停止待ち) → DEACTIVATED(停止済み)
失敗時 → ERROR(エラー) → 再試行で PREPARING / UPDATING / 停止処理へ
DEACTIVATED → 募集中に戻った場合のみ再投稿可能
```

すべての遷移は `status` と `version` を条件にした **条件付き更新（楽観ロック）** で行い、
同じ掲載を複数のリクエスト・ジョブが同時に処理しても、ジモティー側の掲載は1件になります。
さらに投稿 API には `listing:<id>:publish:<n>` の **冪等キー** を渡し、通信のリトライでも重複作成されません。

## 主要コンポーネント

| ディレクトリ | 役割 |
| --- | --- |
| `server/sources` | `PropertySourceAdapter`（authenticate / fetchProperties / fetchPropertyDetails / fetchPropertyImages / checkAvailability / normalizePropertyData）。模擬 ATBB / ITANDI 実装 |
| `server/normalization` | 全角半角・漢数字・住所（丁目・番地・号）・金額（万円・ヶ月）・間取り・設備同義語・和暦・徒歩分数・面積・階数・構造・入居時期の正規化、画像 URL の安全性チェック |
| `server/duplicates` | 重複スコア（EXACT 100 / 管理番号 95 / 住所＋部屋 85 / 建物名＋階＋間取り 65 / 住所＋間取り＋面積 50 ＋補強要素）。統合は管理者の判断のみ |
| `server/content` | `ListingContentProvider`（mock / Anthropic Claude）、`buildFacts`（公開してよい事実のみ・番地は除外）、`validateContent`（事実との矛盾・根拠のない表現の検出） |
| `server/templates` | `{{変数}}`・`{{#if 変数}}…{{/if}}` の展開、セクション順序、プレビュー |
| `server/publishing` | `JimotyPublisher`（create / update / deactivate / delete / getStatus）。模擬ジモティー実装、投稿・更新・停止のサービス |
| `server/monitoring` | 判定ルール（純粋関数）と監視サービス |
| `server/changes` | 取得元との差分比較と変更検知ジョブ |
| `server/jobs` | ジョブ登録（冪等キー・重複実行防止）、実行（排他ロック・指数バックオフ再試行）、DB スケジューラー、ハンドラー |
| `server/logging` | 実行ログ・エラーログ・監査ログ、秘密情報のマスキング |
| `server/settings` | システム設定（Zod スキーマ・既定値つき） |
| `server/demo` | 決定的な模擬データ生成（シード固定）、模擬取得元の操作、デモ用シード |

## 募集状況の判定ルール

`server/monitoring/rules.ts`（設定: システム設定 → 募集状況の監視）

| 取得元の状態 | 判定 |
| --- | --- |
| 募集中 | 募集中（未検出・明示回数をリセット）。募集終了後なら「募集再開」 |
| 募集終了 / 成約済 / 掲載終了 を明示 | `explicitConfirmations` 回連続で確認したら確定 → 停止タスク作成。未達なら「要確認」 |
| 見つからない（404・一覧にない） | 連続回数が `notFoundThreshold` 未満なら「要確認」、達したら「情報削除」→ 停止タスク作成 |
| 判定不能（通信エラー等） | 状態を変更しない（再試行回数 `retryAttempts`、エラーとして記録） |

**1回見つからないだけでは募集終了にしません。** 停止タスクは既定では手動実行（`autoDeactivate` で自動化可能）。

## ジョブとスケジュール

| ジョブ | 既定 | 備考 |
| --- | --- | --- |
| ATBB / ITANDI BB 物件収集 | 3時間ごと | 変更があれば「物件変更の検知」を連鎖実行 |
| 物件変更の検知 | 収集後に実行 | `AFTER_COLLECTION` |
| 重複検知 | 1日ごと | 新着は登録時にも判定 |
| 募集状況の監視 | 6時間ごと | |
| 掲載文の生成 | 無効 | |
| ジモティー投稿 | 30分ごと | 投稿予約（投稿準備中）分のみ。下書きの自動投稿は設定で有効化 |
| 掲載内容の更新・掲載の停止 | 無効 | 手動確認を既定とする |
| エラーの再試行 | 1時間ごと | 再試行可能なエラーのみ |

- スケジューラーは `AutomationSetting.nextRunAt` を参照し、`schedule:<種別>:<予定時刻>` の冪等キーで登録するため、複数プロセスでも二重登録されません。
- 同種ジョブは `AutomationSetting.lockedBy/lockedUntil` による排他ロックで同時に1つだけ実行されます。
- 失敗時は再試行可能なエラーに限り `retryDelaySeconds × 2^(試行回数-1)` 後に再実行（最大 `maxRetries` 回）。
- プロセス再起動で残った待機中ジョブは再投入、1時間以上「実行中」のジョブは失敗扱いにします。

## セキュリティ

- 認証: Auth.js v5（Credentials・JWT セッション 8時間）。パスワードは bcrypt（コスト 12）。ログインは IP・メール単位でレート制限。
- 認可: 管理者 / 運用担当 / 閲覧 の3権限。API は `apiRoute({ role })` で判定し、画面でも操作ボタンを無効化。リクエストごとに DB でユーザーの有効状態・権限を再確認（無効化・権限変更を即時反映）。
- 入力検証: すべての API 入力を Zod で検証（設定は `strict()` で未知の項目を拒否）。
- レート制限: API 書き込み 120回/分・読み取り 600回/分（操作ごとにより厳しい上限）。プロセス内メモリのため、複数インスタンスでは Redis 等の共有ストアに置き換えてください。
- 監査ログ: ユーザー・権限・設定・投稿・停止・重複判断などの操作を記録（管理者のみ閲覧）。
- ログの秘匿化: パスワード・API キー・トークン・Cookie・接続文字列をキー名と値パターンの両方でマスク。
- セキュリティヘッダー: `X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff` など。
- 公開情報: 掲載文・掲載先には番地を含めず、位置情報は約100m単位に丸めます。画像は許可されたパスのみ。

## 外部連携の差し替え

本リポジトリの連携はすべて模擬実装です。実連携を追加する場合:

1. **各社が正式に提供する API・連携方法を利用し、利用規約・許諾を確認してください。** スクレイピング、認証の回避、CAPTCHA の回避、プラットフォームの制限の回避は行わないでください。
2. 取得元: `PropertySourceAdapter` を実装し、`server/sources/registry.ts` で `INTEGRATION_MODE=live` 時に返すようにします。
3. 投稿先: `JimotyPublisher` を実装し（`isSimulated: false`）、`server/publishing/registry.ts` で返すようにします。冪等キーに対応できない API の場合は、投稿前に既存掲載の照会を行ってください。
4. 認証情報は環境変数またはシークレット管理で渡し、ログに出力しないでください（`server/logging/sanitize.ts`）。

`isSimulated` が true の結果は画面上で「模擬」「デモ」と明示され、実際に掲載されたとは表示されません。

## データモデル（主要テーブル）

| テーブル | 内容 |
| --- | --- |
| `User` / `AuditLog` | ユーザー・監査ログ |
| `PropertySource` / `CollectionRun` | 取得元と収集実行履歴 |
| `Property` / `PropertyImage` / `PropertyHistory` / `PropertyChange` | 正規化済み物件・画像・履歴・変更（反映状況つき） |
| `DuplicateCandidate` | 重複候補（スコア・根拠・判断） |
| `Listing` / `ListingHistory` / `ListingTemplate` | 掲載（1物件1掲載）・投稿履歴（手順つき）・テンプレート |
| `AutomationSetting` / `AutomationJob` | 自動化設定（スケジュール・ロック）・ジョブ |
| `ExecutionLog` / `ErrorLog` | 処理ログ・エラー（再試行情報） |
| `SystemSetting` | システム設定（JSON・Zod 検証） |
| `DemoSourceRecord` / `DemoJimotyListing` | 模擬取得元・模擬ジモティーのデータ（デモ用） |

## テスト

| 種類 | 場所 | 内容 |
| --- | --- | --- |
| 単体 | `tests/unit` | 正規化・重複スコア・監視ルール・テンプレート・事実確認・模擬生成（全デモ物件で矛盾なし）・変更比較・ログマスキング・模擬データ |
| 統合・DB | `tests/integration` | 収集→登録、同時投稿で1件のみ、賃料変更→更新待ち→更新、監視（1回未検出では終了しない・確認回数・停止）、スケジューラーの冪等性・孤立ジョブ、エラー記録→再試行 |
| API | `tests/api` | 401 / 403 / 400、ジョブ登録と監査ログ、設定・ユーザー作成の検証、デモ操作、ヘルスチェック |
| E2E | `tests/e2e` | 取得→生成→プレビュー→投稿→賃料変更→再取得→更新→募集終了→監視→停止 を画面操作で実行、閲覧ユーザーの権限 |
