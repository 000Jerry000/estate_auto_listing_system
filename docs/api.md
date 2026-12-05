# API リファレンス

管理画面が使用する内部 API です。すべて JSON。認証は Auth.js のセッション Cookie（`/api/health` を除く）。

## 共通仕様

| 項目 | 内容 |
| --- | --- |
| 権限 | `VIEWER`（閲覧）＜ `OPERATOR`（運用担当）＜ `ADMIN`（管理者）。下表の「権限」以上が必要 |
| 入力検証 | Zod。GET はクエリパラメーター、それ以外は JSON ボディ |
| レート制限 | ユーザー単位。既定: 書き込み 120回/分、読み取り 600回/分（個別指定あり） |
| 監査 | 状態を変更する操作は監査ログに記録 |

### エラー形式

```json
{ "error": "入力内容に誤りがあります。", "issues": [{ "path": "source", "message": "..." }] }
```

| ステータス | 意味 |
| --- | --- |
| 400 | 入力エラー（`issues` に項目ごとの内容） |
| 401 | 未ログイン・ユーザー無効 |
| 403 | 権限不足 |
| 404 | 対象が存在しない |
| 409 | 状態の競合（既に投稿済み・処理中・統合済みなど） |
| 429 | レート制限 |
| 500 | サーバーエラー（詳細はログのみ・秘密情報はマスク） |

## エンドポイント

### システム・ジョブ

| メソッド | パス | 権限 | 説明 |
| --- | --- | --- | --- |
| GET | `/api/health` | 不要 | `{ status, database, jobDriver, time }` |
| GET / POST | `/api/cron/tick` | `Authorization: Bearer <CRON_SECRET>` | 実行時刻を過ぎた自動化の登録・実行、取り残されたジョブの再投入。`{ ok, enqueued, time }` |
| GET | `/api/dashboard/stats` | VIEWER | ダッシュボード統計（DB 集計） |
| GET | `/api/jobs?ids=<uuid,...>&limit=30` | VIEWER | ジョブ一覧・指定ジョブの状態（進捗ポーリング用） |
| GET | `/api/jobs/:id` | VIEWER | ジョブの詳細 |

### 物件取得

| メソッド | パス | 権限 | ボディ | 説明 |
| --- | --- | --- | --- | --- |
| POST | `/api/collection/run` | OPERATOR | `{ source: "ATBB" \| "ITANDI" \| "BOTH" }` | 取得ジョブを登録。実行中の同種ジョブがあれば既存を返す。`{ jobId, jobIds, message }`（20回/分） |
| POST | `/api/sources/:code/test` | OPERATOR | – | 取得元への接続テスト（10回/分） |
| POST | `/api/duplicates/:id/resolve` | OPERATOR | `{ decision: "merge" \| "not_duplicate", primaryId? }` | 重複候補の判断。統合時、副物件の掲載は停止タスクへ |
| PATCH | `/api/demo/source-records/:id` | OPERATOR | `{ rent?, managementFee?, status? }` | **デモ専用**: 模擬取得元のデータを変更（`INTEGRATION_MODE=demo` のみ） |

### 物件

| メソッド | パス | 権限 | ボディ / クエリ | 説明 |
| --- | --- | --- | --- | --- |
| GET | `/api/properties` | VIEWER | `q, addr, source, rentMin, rentMax, plan, status, pub, dup, sort, page` | 物件一覧（検索・絞り込み・ページング） |
| GET | `/api/properties/:id` | VIEWER | – | 物件詳細 |
| PATCH | `/api/properties/:id` | OPERATOR | `{ name, rent, managementFee, deposit, keyMoney, floorPlan, area, ... }` | 物件情報の手動修正（変更履歴に記録、掲載中なら更新待ち） |
| POST | `/api/properties/:id/generate` | OPERATOR | `{ templateId? }` | 掲載文の生成（30回/分） |
| POST | `/api/properties/:id/publish` | OPERATOR | – | 掲載の作成（未作成時）と投稿。`{ ok, status, externalListingId, simulated, message, steps[] }` |
| POST | `/api/properties/bulk` | OPERATOR | `{ action: "publish" \| "deactivate" \| "monitor", ids: uuid[] (1–200) }` | 一括操作（ジョブとして実行） |

### 掲載

| メソッド | パス | 権限 | ボディ | 説明 |
| --- | --- | --- | --- | --- |
| GET | `/api/listings/:id` | VIEWER | – | 掲載詳細 |
| PATCH | `/api/listings/:id` | OPERATOR | `{ title (5–60), description (20–5000), imageUrls }` | タイトル・本文・画像の編集（画像は物件の画像のみ）。投稿済みなら更新待ち |
| POST | `/api/listings/:id/publish` | OPERATOR | – | 投稿・再投稿 |
| POST | `/api/listings/:id/update` | OPERATOR | – | 更新待ちの内容をジモティーに反映 |
| POST | `/api/listings/:id/deactivate` | OPERATOR | `{ reason?, execute? }` | 停止タスクの作成（`execute: true` で即時停止） |
| POST | `/api/listings/:id/execute-deactivation` | OPERATOR | – | 停止待ちの掲載を停止 |
| POST | `/api/listings/:id/sync` | OPERATOR | – | ジモティー側の掲載状態を取得して同期 |

投稿結果の `simulated: true` は模擬ジモティーへの投稿であることを示します（実際には掲載されていません）。

### 自動化

| メソッド | パス | 権限 | ボディ | 説明 |
| --- | --- | --- | --- | --- |
| PATCH | `/api/automation/:type` | ADMIN | `{ enabled?, triggerMode?: "INTERVAL" \| "AFTER_COLLECTION", intervalMinutes? (5–10080), batchSize?, maxRetries?, retryDelaySeconds? }` | 自動化設定の変更（次回実行時刻を再計算） |
| POST | `/api/automation/:type/run` | OPERATOR | `{ full? }` | 今すぐ実行（実行中なら既存ジョブを返す） |

`:type` は `COLLECT_ATBB, COLLECT_ITANDI, DETECT_CHANGES, DETECT_DUPLICATES, MONITOR_AVAILABILITY, GENERATE_CONTENT, PUBLISH_LISTINGS, UPDATE_LISTINGS, DEACTIVATE_LISTINGS, RETRY_ERRORS`。

### 投稿テンプレート

| メソッド | パス | 権限 | 説明 |
| --- | --- | --- | --- |
| GET / POST | `/api/templates` | VIEWER / OPERATOR | 一覧 / 作成 |
| GET / PATCH / DELETE | `/api/templates/:id` | VIEWER / OPERATOR | 取得 / 更新 / 削除（既定テンプレートは削除不可） |
| POST | `/api/templates/:id/duplicate` | OPERATOR | 複製 |
| POST | `/api/templates/:id/default` | OPERATOR | 既定に設定 |
| POST | `/api/templates/preview` | VIEWER | `{ titleTemplate, descriptionTemplate, sectionOrder, contactInfo, callToAction, propertyId? }` → `{ title, description, unknownVariables }` |

テンプレート本体: `{ name, description?, titleTemplate, descriptionTemplate, sectionOrder: ("highlights"\|"conditions"\|"access"\|"equipment"\|"overview")[], contactInfo?, callToAction? }`

### エラー管理

| メソッド | パス | 権限 | 説明 |
| --- | --- | --- | --- |
| POST | `/api/errors/:id/retry` | OPERATOR | 再試行（成功で解決済み） |
| POST | `/api/errors/:id/resolve` | OPERATOR | 対応済みにする |
| POST | `/api/errors/retry-all` | OPERATOR | 再試行可能なエラーを一括再試行（ジョブ登録） |

### 設定・ユーザー（管理者）

| メソッド | パス | 説明 |
| --- | --- | --- |
| GET / PATCH | `/api/settings/:key` | `key`: `monitoring` / `publishing` / `ai` / `demo`。PATCH は部分更新（未知の項目は 400）。Claude 選択時は `ANTHROPIC_API_KEY` が必要（未設定なら 409） |
| GET / POST | `/api/users` | 一覧 / 作成 `{ name, email, role, password }`（パスワードは10文字以上・英字と数字を含む） |
| PATCH | `/api/users/:id` | `{ name?, role?, isActive?, password? }`。自分自身の権限変更・無効化、最後の有効な管理者の削除は不可 |

## 例

```bash
# 物件取得ジョブの登録（ブラウザのセッション Cookie が必要）
curl -X POST https://admin.example.jp/api/collection/run \
  -H 'content-type: application/json' -b 'authjs.session-token=…' \
  -d '{"source":"BOTH"}'
# → {"jobId":"…","jobIds":["…","…"],"message":"ATBB・ITANDI BBからの物件取得を開始しました。"}

# 進捗の確認
curl 'https://admin.example.jp/api/jobs?ids=<jobId>' -b 'authjs.session-token=…'
```
