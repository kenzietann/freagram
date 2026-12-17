import type { Messages } from './index';

/** Japanese. Keyed by the English text; see scripts/check-i18n.mjs. */
export const ja: Messages = {
  'Diagrams — Freagram': 'ダイアグラム — Freagram',
  'Favourites — Freagram': 'お気に入り — Freagram',
  'Shared with me — Freagram': '共有されたもの — Freagram',
  'Trash — Freagram': 'ゴミ箱 — Freagram',
  'Folder — Freagram': 'フォルダー — Freagram',
  'Sign in — Freagram': 'サインイン — Freagram',
  'Forgot your password? — Freagram': 'パスワードをお忘れですか？ — Freagram',
  'Choose a new password — Freagram': '新しいパスワードを設定 — Freagram',
  'Creating your account — Freagram': 'アカウントを作成中 — Freagram',
  'Confirm your email address — Freagram': 'メールアドレスの確認 — Freagram',
  'Create an account — Freagram': 'アカウント作成 — Freagram',
  'Diagram — Freagram': 'ダイアグラム — Freagram',
  'Shared diagram — Freagram': '共有されたダイアグラム — Freagram',
  'Freagram — diagrams you write, draw and share with your agents':
    'Freagram — 書いて、描いて、エージェントと共有するダイアグラム',
  'Connect an AI agent — Freagram': 'AI エージェントを接続 — Freagram',
  'Profile — Freagram': 'プロフィール — Freagram',
  'Appearance — Freagram': '表示 — Freagram',
  'Password — Freagram': 'パスワード — Freagram',
  'Connected accounts — Freagram': '連携アカウント — Freagram',
  'API keys — Freagram': 'API キー — Freagram',
  'AI assistant — Freagram': 'AI アシスタント — Freagram',
  'Delete account — Freagram': 'アカウントの削除 — Freagram',
  'Page not found — Freagram': 'ページが見つかりません — Freagram',
  'Go to': '移動',
  Appearance: '表示',
  Account: 'アカウント',
  'Sign out': 'サインアウト',
  'Claude Sonnet 5.5': 'Claude Sonnet 5.5',
  'Balanced. A good default for diagrams.':
    'バランス型。ダイアグラムにはこれが標準です。',
  'Claude Opus 5.5': 'Claude Opus 5.5',
  'For large or intricate diagrams.': '大きく複雑なダイアグラム向け。',
  'Claude Haiku 5.5': 'Claude Haiku 5.5',
  'The fastest and cheapest.': '最も速く、最も安価。',
  'Claude Fable 5.2': 'Claude Fable 5.2',
  'The most capable, and the most expensive.': '最も高性能で、最も高価。',
  'Open weights, answered very fast.':
    'オープンウェイト。とても速く応答します。',
  'OpenRouter picks a model for each request.':
    'OpenRouter がリクエストごとにモデルを選びます。',
  'Paste your API key.': 'API キーを貼り付けてください。',
  'An API key has no spaces or line breaks in it.':
    'API キーにスペースや改行は含まれません。',
  'That does not look like an API key.': 'API キーの形式ではないようです。',
  'Anthropic did not accept this API key. Check that it is complete and still active.':
    'Anthropic はこの API キーを受け付けませんでした。キーが完全で、まだ有効か確認してください。',
  'Anthropic reports a billing problem for this key. Check the plan and the credit of its account.':
    'Anthropic からこのキーの支払いに問題があると報告されています。アカウントのプランとクレジットを確認してください。',
  'This diagram is too large to send to the assistant.':
    'このダイアグラムは大きすぎて、アシスタントに送れません。',
  'Anthropic is turning requests for this key away for now (a rate or spending limit). Try again later.':
    'Anthropic は現在このキーのリクエストを受け付けていません（回数または利用額の上限）。後でもう一度お試しください。',
  'Anthropic is having trouble at the moment. Try again shortly.':
    'Anthropic で現在問題が発生しています。少ししてからもう一度お試しください。',
  'Anthropic took too long to answer. Try again.':
    'Anthropic の応答に時間がかかりすぎました。もう一度お試しください。',
  'Could not reach Anthropic. Check your connection; a browser extension or a company network may be blocking api.anthropic.com.':
    'Anthropic に接続できませんでした。接続を確認してください。ブラウザー拡張機能や社内ネットワークが api.anthropic.com をブロックしている可能性があります。',
  'The assistant failed unexpectedly. Try again.':
    'アシスタントで予期しないエラーが起きました。もう一度お試しください。',
  'This diagram is too large for the model to work on.':
    'このダイアグラムは大きすぎて、モデルが扱えません。',
  'The answer was cut off: this diagram is too long for the assistant to write out in one go.':
    '回答が途中で切れました。このダイアグラムは長すぎて、アシスタントが一度に書き出せません。',
  'The assistant could not be loaded. Check your connection and try again.':
    'アシスタントを読み込めませんでした。接続を確認して、もう一度お試しください。',
  'Could not reach {provider}. Check your connection; a browser extension or a company network may be blocking it.':
    '{provider} に接続できませんでした。接続を確認してください。ブラウザー拡張機能や社内ネットワークがブロックしている可能性があります。',
  '{provider} did not accept this API key. Check that it is complete and still active.':
    '{provider} はこの API キーを受け付けませんでした。キーが完全で、まだ有効か確認してください。',
  '{provider} reports a billing problem for this key. Check the plan and the credit of its account.':
    '{provider} からこのキーの支払いに問題があると報告されています。アカウントのプランとクレジットを確認してください。',
  '{provider} does not allow this with your key. {detail}':
    '{provider} はあなたのキーでこの操作を許可していません。{detail}',
  'The model “{model}” is not available from {provider} for this key. Choose another model.':
    'モデル「{model}」は、このキーでは {provider} で利用できません。別のモデルを選んでください。',
  '{provider} is turning requests for this key away for now (a rate or spending limit). Try again later.':
    '{provider} は現在このキーのリクエストを受け付けていません（回数または利用額の上限）。後でもう一度お試しください。',
  '{provider} is having trouble at the moment. Try again shortly.':
    '{provider} で現在問題が発生しています。少ししてからもう一度お試しください。',
  '{provider} could not take this request. {detail}':
    '{provider} はこのリクエストを処理できませんでした。{detail}',
  '{provider} declined this request.':
    '{provider} はこのリクエストを断りました。',
  '{provider} gave no answer. Try again.':
    '{provider} から回答がありませんでした。もう一度お試しください。',
  'Something went wrong. Please try again.':
    '問題が発生しました。もう一度お試しください。',
  'Cannot reach Freagram. Check your connection and try again.':
    'Freagram に接続できません。接続を確認して、もう一度お試しください。',
  'Too many requests. Wait a moment and try again.':
    'リクエストが多すぎます。少し待ってから、もう一度お試しください。',
  Language: '言語',
  'Command palette': 'コマンドパレット',
  'Type a command…': 'コマンドを入力…',
  'Sheet {n}': 'シート {n}',
  'No command matches “{query}”.':
    '「{query}」に一致するコマンドはありません。',
  'Type {*} to confirm': '確認のため {*} と入力してください',
  Cancel: 'キャンセル',
  'just now': 'たった今',
  'Dismiss notification': '通知を閉じる',
  'Connect an AI agent': 'AI エージェントを接続',
  'Model Context Protocol': 'Model Context Protocol',
  'The server': 'サーバー',
  'Copy the server address': 'サーバーのアドレスをコピー',
  Copied: 'コピーしました',
  Copy: 'コピー',
  'A key for the agent': 'エージェント用のキー',
  'The agent acts as you, limited to what its key allows. Give each agent its own key, so you can revoke one without disturbing the others.':
    'エージェントはキーで許可された範囲で、あなたとして動作します。エージェントごとに別のキーを使えば、他に影響を与えずに 1 つだけ取り消せます。',
  '“{name}” is filled in below': '「{name}」を下に入力しました',
  'Copy what you need now. Freagram does not store the key and cannot show it again once you leave this page.':
    '必要なものは今コピーしてください。Freagram はキーを保存しないため、このページを離れると再表示できません。',
  'Copy the key': 'キーをコピー',
  'Take the key off this page': 'このページからキーを消す',
  Name: '名前',
  'The agent may': 'エージェントにできること',
  'Read and change diagrams': 'ダイアグラムの閲覧と変更',
  'Only read diagrams': 'ダイアグラムの閲覧のみ',
  'Create key': 'キーを作成',
  'Already have a key? Put it where the snippets below say {*}.':
    'キーをお持ちの場合は、下のスニペットの {*} の部分に入れてください。',
  'Manage your keys': 'キーを管理',
  'Add Freagram to your agent': 'エージェントに Freagram を追加',
  Agent: 'エージェント',
  Terminal: 'ターミナル',
  'Copy the setup for {client}': '{client} の設定をコピー',
  'Replace {*} with a key — or create one in step 2 and it is filled in for you.':
    '{*} をキーに置き換えてください。手順 2 でキーを作成すると自動で入力されます。',
  'Try it': '試してみる',
  'Ask your agent something like:':
    'エージェントにこんなふうに頼んでみましょう：',
  "What the agent creates and changes appears among your diagrams, and each change is in the diagram's history under the name of its key.":
    'エージェントが作成・変更したものはあなたのダイアグラムに表示され、各変更はキーの名前でダイアグラムの履歴に残ります。',
  'What the agent can do': 'エージェントにできること',
  Read: '閲覧',
  Change: '変更',
  'Diagrams are also available as MCP resources ({*}), for clients that attach resources to a conversation. The same things are possible without MCP through the REST API.':
    'ダイアグラムは MCP リソース（{*}）としても利用でき、リソースを会話に添付するクライアントで使えます。MCP を使わなくても、REST API で同じことができます。',
  'Open-source licenses': 'オープンソースライセンス',
  'Freagram is built on open-source software, including Mermaid.':
    'Freagram は Mermaid をはじめとするオープンソースソフトウェアで作られています。',
  'Privacy policy — Freagram': 'プライバシーポリシー — Freagram',
  'Privacy policy': 'プライバシーポリシー',
  'I have read and agree to the {*}.': '{*}を読み、同意します。',
  'privacy policy': 'プライバシーポリシー',
  'Tick the privacy policy box above to continue with these, too.':
    'Google・GitHub で続ける場合も、上のプライバシーポリシーのチェックが必要です。',
  'You are new to Freagram: tick the privacy policy box, then continue with Google or GitHub again.':
    'Freagram は初めてのようです。プライバシーポリシーにチェックしてから、もう一度 Google または GitHub で続けてください。',
  'In effect from {date}': '{date} から適用',
  'What Freagram keeps about you, why, and what you can do about it, in plain words.':
    'Freagram があなたについて何を保存し、なぜ使い、あなたが何をできるのかを、わかりやすくまとめました。',
  'Questions or requests about your data:':
    'あなたのデータについてのご質問・ご依頼：',
  'Who runs Freagram': 'Freagram の運営者',
  'Freagram is run by Kenzie Tandera, an individual developer in Japan. For anything about your data, write to {email}.':
    'Freagram は日本在住の個人開発者、Kenzie Tandera が運営しています。データに関することは {email} までご連絡ください。',
  'What we keep': '保存する情報',
  'Your account': 'アカウント',
  'Your name and email address. If you sign up with a password, also your username and a scrambled (hashed) form of the password: we never keep the password itself.':
    '名前とメールアドレス。パスワードで登録した場合は、ユーザー名と、パスワードを復元できない形に変換したもの（ハッシュ）も保存します。パスワードそのものは保存しません。',
  'Google and GitHub': 'Google と GitHub',
  'If you sign in with them: your account id there, the email address and name they share, and the address of your profile picture.':
    'これらでサインインした場合：そのサービスでのアカウント ID、共有されるメールアドレスと名前、プロフィール画像のアドレス。',
  'Your diagrams and folders, their version history, and who you share them with, including the email addresses you invite.':
    'ダイアグラムとフォルダ、そのバージョン履歴、共有相手（招待したメールアドレスを含む）。',
  'Signing in': 'サインイン',
  'Your sessions and the API keys you create. Only scrambled forms of their secrets are stored.':
    'セッションと、あなたが作成した API キー。秘密の部分は復元できない形でのみ保存します。',
  'While you are in a shared diagram, the people in it see your name, your cursor and what you select. This is passed on live and not stored.':
    '共有されたダイアグラムを開いている間、同じ図にいる人にはあなたの名前、カーソル、選択中のものが見えます。これはリアルタイムで伝えるだけで、保存はしません。',
  'Server logs': 'サーバーログ',
  'Each request is logged with its time, the page asked for and the type of browser, and the logs are deleted after 14 days. Your IP address is used for a short time to stop repeated sign-in attempts; it is not written to the logs.':
    'リクエストごとに、日時、開いたページ、ブラウザーの種類を記録します。記録は14日後に削除します。IPアドレスはサインインの繰り返しを防ぐために短い間だけ使い、記録には残しません。',
  'What stays in your browser': 'ブラウザにだけ残るもの',
  'Your theme, language and keyboard shortcuts, and the keys you enter for the AI assistant, are kept in your browser, not on our servers.':
    'テーマ、言語、キーボードショートカット、AI アシスタント用に入力したキーは、サーバーではなくあなたのブラウザに保存されます。',
  'When you use the AI assistant, your browser sends your request and the diagram straight to the AI provider you chose (such as Anthropic, OpenAI or Google). It never passes through Freagram, and that provider’s own privacy policy applies.':
    'AI アシスタントを使うと、ブラウザがリクエストとダイアグラムを、あなたが選んだ AI プロバイダー（Anthropic、OpenAI、Google など）に直接送ります。Freagram を経由することはなく、そのプロバイダーのプライバシーポリシーが適用されます。',
  'Why we use it': '利用目的',
  'To run Freagram: to sign you in, save and show your diagrams, let you share them and work on them together, and send the emails you need (confirming your address, resetting your password, invitations).':
    'Freagram を提供するため：サインイン、ダイアグラムの保存と表示、共有と共同編集、必要なメール（メールアドレスの確認、パスワードの再設定、招待）の送信。',
  'To keep Freagram and the people using it safe from abuse and attacks.':
    'Freagram と利用者を、不正利用や攻撃から守るため。',
  'We do not sell your data, show ads, or track you. The only analytics are the visit counts from Cloudflare described below, which use no cookies.':
    'データを売ったり、広告を表示したり、あなたを追跡したりはしません。分析は下に書いた Cloudflare の訪問数の集計だけで、Cookie は使いません。',
  'Who else handles it': 'データを取り扱う他の事業者',
  'Carries and protects all traffic to Freagram. It tells us which country a visit comes from; we use that only to choose the language Freagram starts in. It also counts visits and how fast pages load for us (Cloudflare Web Analytics), without cookies and without telling us who you are.':
    'Freagram へのすべての通信を中継し、保護します。アクセス元の国を教えてくれますが、Freagram を最初に表示する言語を選ぶためだけに使います。また、Cookie を使わず、あなたが誰かを知らせることなく、訪問数とページの表示速度を集計します（Cloudflare Web Analytics）。',
  'Sends our emails, so it receives your email address and what the email says.':
    'メールを送信するため、あなたのメールアドレスとメールの内容を受け取ります。',
  'Only when you choose to sign in with them.':
    'あなたがこれらでサインインすることを選んだ場合のみ。',
  'Cloudflare and Resend are companies in the United States, so what they handle may be processed outside Japan. Apart from them, we share your data only when the law requires it.':
    'Cloudflare と Resend は米国の企業のため、これらが扱うデータは日本国外で処理されることがあります。これら以外にデータを提供するのは、法令に基づく場合のみです。',
  'How long we keep it': '保存期間',
  'As long as you have an account. Deleting your account (Settings → Delete account) removes it and the diagrams you own straight away.':
    'アカウントがある間は保存します。アカウントを削除すると（設定 → アカウントの削除）、アカウントとあなたが所有するダイアグラムはすぐに削除されます。',
  'A sign-up that is never confirmed is removed when its link expires.':
    '確認されなかった登録は、確認リンクの有効期限が切れた時点で削除されます。',
  'Your choices': 'あなたができること',
  'In Settings you can change your name, connect or disconnect Google and GitHub, and delete your account at any time.':
    '設定から、名前の変更、Google・GitHub の連携と解除、アカウントの削除がいつでもできます。',
  'You can also ask us what we keep about you, to correct it, to stop using it, or to delete it. Write to {email} and we will answer as soon as we can.':
    '保存している情報の開示、訂正、利用停止、削除を求めることもできます。{email} までご連絡いただければ、できるだけ早くお返事します。',
  'Keeping it safe': '安全管理',
  'Passwords and secrets are stored only in hashed form, every connection is encrypted (HTTPS), and only the operator can reach the servers. No system is perfectly safe: if something puts your data at risk, we will tell you.':
    'パスワードと秘密情報はハッシュ化した形でのみ保存し、通信はすべて暗号化（HTTPS）しています。サーバーにアクセスできるのは運営者だけです。完全に安全なシステムはありませんが、データが危険にさらされる事態が起きた場合はお知らせします。',
  'Changes to this policy': 'このポリシーの変更',
  'If this policy changes, the date at the top changes too. For a change that matters, we will tell you in Freagram before it applies.':
    'このポリシーを変更した場合は、上部の日付も更新します。重要な変更は、適用前に Freagram 上でお知らせします。',
  'API reference': 'API リファレンス',
  'Draw a sequence diagram of our login flow in Freagram.':
    'Freagram でログインの流れをシーケンス図にして。',
  'Find my checkout diagram in Freagram and add a refund path to it.':
    'Freagram で購入手続きのダイアグラムを探して、返金の経路を追加して。',
  'Render the “Architecture” diagram from Freagram and tell me what is missing.':
    'Freagram の「Architecture」ダイアグラムを描画して、足りないものを教えて。',
  'Key created and filled in below': 'キーを作成し、下に入力しました',
  'Could not create the key.': 'キーを作成できませんでした。',
  'Could not copy. Select the text and copy it by hand.':
    'コピーできませんでした。テキストを選択して手動でコピーしてください。',
  'Run this once in a terminal:': 'ターミナルで一度だけ実行します:',
  'Then start Claude Code and type /mcp: Freagram should be listed as connected.':
    '次に Claude Code を起動して /mcp と入力します。Freagram が接続済みとして表示されるはずです。',
  'Add Freagram to your MCP servers:': 'MCP サーバーに Freagram を追加します:',
  'Use the file in your home folder rather than a project’s .cursor/mcp.json: a key in a project file is easily committed by accident.':
    'プロジェクトの .cursor/mcp.json ではなく、ホームフォルダーのファイルを使ってください。プロジェクトのファイルにあるキーは、誤ってコミットされやすいからです。',
  'Add Freagram to the workspace’s MCP servers:':
    'ワークスペースの MCP サーバーに Freagram を追加します:',
  'VS Code asks for the key the first time and keeps it in its secret storage, so the key never ends up in the file.':
    'VS Code は初回にキーを尋ね、シークレット ストレージに保管します。キーがファイルに書かれることはありません。',
  'Claude Desktop starts MCP servers as local commands; the mcp-remote bridge (needs Node.js) connects it to Freagram:':
    'Claude Desktop は MCP サーバーをローカル コマンドとして起動します。mcp-remote ブリッジ（Node.js が必要）で Freagram に接続します:',
  'Any client that speaks MCP over Streamable HTTP works: give it the server address and an Authorization header. To check the connection by hand:':
    'Streamable HTTP で MCP を使えるクライアントなら利用できます。サーバーのアドレスと Authorization ヘッダーを指定してください。手動で接続を確認するには:',
  'The answer lists the tools the key may use. The server is stateless: there is no session to open first.':
    '応答には、キーで使えるツールが一覧表示されます。サーバーはステートレスなので、先にセッションを開く必要はありません。',
  'Folders and views': 'フォルダーとビュー',
  'Folder path': 'フォルダーのパス',
  'All diagrams': 'すべてのダイアグラム',
  'Search diagrams by title or content': 'タイトルや内容でダイアグラムを検索',
  'Search title or content': 'タイトルや内容を検索',
  'Sort by': '並べ替え',
  Layout: 'レイアウト',
  'Grid view': 'グリッド表示',
  'List view': 'リスト表示',
  'Empty trash': 'ゴミ箱を空にする',
  'Diagrams in the trash can be restored for 30 days. After that they are deleted for good.':
    'ゴミ箱のダイアグラムは 30 日間復元できます。その後は完全に削除されます。',
  'Sub-folders': 'サブフォルダー',
  '{count} found': '{count} 件見つかりました',
  'Loading diagrams': 'ダイアグラムを読み込み中',
  'Try again': '再試行',
  'This folder does not exist': 'このフォルダーは存在しません',
  'It may have been deleted. Its diagrams, if any, are in the trash.':
    '削除された可能性があります。中のダイアグラムはゴミ箱にあります。',
  'Back to all diagrams': 'すべてのダイアグラムに戻る',
  'No matches': '一致なし',
  'Nothing here matches “{query}”. Search looks at titles and at the Mermaid source.':
    '「{query}」に一致するものはありません。検索はタイトルと Mermaid のソースを対象にします。',
  'Clear search': '検索をクリア',
  'The trash is empty': 'ゴミ箱は空です',
  'Diagrams you delete stay here for 30 days before they are removed for good.':
    '削除したダイアグラムは、完全に削除されるまで 30 日間ここに残ります。',
  'Nothing has been shared with you yet': '共有されたものはまだありません',
  'Diagrams other people invite you to, and shared links you choose to keep, are collected here.':
    '招待されたダイアグラムや、保存した共有リンクがここに集まります。',
  'No favourites yet': 'お気に入りはまだありません',
  'Star the diagrams you come back to and they will be collected here.':
    'よく使うダイアグラムに星を付けると、ここに集まります。',
  'This folder is empty': 'このフォルダーは空です',
  'Create a diagram here, or drag one onto the folder in the sidebar.':
    'ここでダイアグラムを作成するか、サイドバーのフォルダーにドラッグしてください。',
  'New diagram': '新規ダイアグラム',
  'Create your first diagram': '最初のダイアグラムを作成',
  'Write Mermaid, watch it render, share it. Start blank or from one of the templates.':
    'Mermaid を書けば、その場で描画され、共有できます。白紙から、またはテンプレートから始めましょう。',
  'Showing {shown} of {total}': '{total} 中 {shown} 件を表示',
  'Load more': 'さらに読み込む',
  Favourites: 'お気に入り',
  'Shared with me': '共有されたもの',
  Trash: 'ゴミ箱',
  Folder: 'フォルダー',
  '{n} diagram': '{n} 件のダイアグラム',
  '{n} diagrams': '{n} 件のダイアグラム',
  'Folder {name}: {count}': 'フォルダー {name}: {count}',
  'Show the parts one by one, full screen': 'パーツを全画面で 1 つずつ表示',
  Present: 'プレゼン',
  Presentation: 'プレゼンテーション',
  'Previous part': '前のパーツ',
  'Next part': '次のパーツ',
  'End the presentation': 'プレゼンを終了',
  'Make a diagram of each part, in a new folder':
    '各パーツを新しいフォルダー内の図にする',
  'Split into a folder': 'フォルダーに分割',
  'Make a diagram of each of the {n} parts, in a new folder “{folder}”? They are copies: “{title}” stays as it is.':
    '{n} 個のパーツをそれぞれ図にして、新しいフォルダー「{folder}」に入れますか？コピーなので「{title}」はそのまま残ります。',
  Split: '分割',
  'Could not create the folder.': 'フォルダーを作成できませんでした。',
  'Open the folder': 'フォルダーを開く',
  Embed: '埋め込み',
  'Copy Markdown that shows the diagram as a picture, always its latest version (for a README or docs)':
    '図を画像として表示する Markdown をコピー（常に最新版。README やドキュメント用）',
  'Markdown copied. The picture shows the latest version, to anyone.':
    'Markdown をコピーしました。画像には最新版が誰にでも表示されます。',
  'Since then:': 'それ以降:',
  '{n} added': '追加 {n}',
  '{n} removed': '削除 {n}',
  '{n} changed': '変更 {n}',
  'Mark on the drawing': '図に表示',
  'The drawing is the same now.': '図は現在と同じです。',
  '{n} parts are now diagrams in “{folder}”':
    '{n} 個のパーツが「{folder}」の図になりました',
  '{failed} of {n} parts could not be made into diagrams':
    '{n} 個中 {failed} 個のパーツを図にできませんでした',
  'Last edited': '最終編集',
  'Newest first': '新しい順',
  'Oldest first': '古い順',
  'Title A–Z': 'タイトル A–Z',
  'Title Z–A': 'タイトル Z–A',
  'Could not load your diagrams.': 'ダイアグラムを読み込めませんでした。',
  'Could not load more diagrams.': '続きを読み込めませんでした。',
  'Could not load your folders.': 'フォルダーを読み込めませんでした。',
  'Could not create the diagram.': 'ダイアグラムを作成できませんでした。',
  'Rename diagram': 'ダイアグラムの名前を変更',
  Title: 'タイトル',
  Rename: '名前を変更',
  'Could not update favourites.': 'お気に入りを更新できませんでした。',
  'Created “{title}” in your diagrams':
    '「{title}」をあなたのダイアグラムに作成しました',
  'Created “{title}”': '「{title}」を作成しました',
  'Remove “{title}” from your list?': '「{title}」を一覧から外しますか？',
  'You will no longer be able to open it. {owner} can share it with you again.':
    '開けなくなります。{owner} さんが再度共有することはできます。',
  Remove: '外す',
  '“{title}” removed from your list': '「{title}」を一覧から外しました',
  'Move “{title}”': '「{title}」を移動',
  'Move here': 'ここに移動',
  'Moved to {folder}': '{folder} に移動しました',
  'Moved to the top level': '最上位に移動しました',
  Undo: '元に戻す',
  '“{title}” moved to the trash': '「{title}」をゴミ箱に移動しました',
  '“{title}” restored': '「{title}」を復元しました',
  'Delete permanently?': '完全に削除しますか？',
  '“{title}” and its history will be deleted for good. This cannot be undone.':
    '「{title}」とその履歴は完全に削除されます。元に戻せません。',
  'Delete permanently': '完全に削除',
  'Empty the trash?': 'ゴミ箱を空にしますか？',
  '{n} diagram will be deleted for good. This cannot be undone.':
    '{n} 件のダイアグラムが完全に削除されます。元に戻せません。',
  '{n} diagrams will be deleted for good. This cannot be undone.':
    '{n} 件のダイアグラムが完全に削除されます。元に戻せません。',
  'Folder name': 'フォルダー名',
  'Create folder': 'フォルダーを作成',
  'Rename folder': 'フォルダーの名前を変更',
  'Move “{name}”': '「{name}」を移動',
  'Delete “{name}”?': '「{name}」を削除しますか？',
  'The folder and its sub-folders will be deleted. The diagrams inside are moved to the trash, where they can be restored for 30 days.':
    'フォルダーとサブフォルダーが削除されます。中のダイアグラムはゴミ箱に移動し、30 日間は復元できます。',
  'Delete folder': 'フォルダーを削除',
  'deleted {when}': '{when}に削除',
  '{n} day left': '残り {n} 日',
  '{n} days left': '残り {n} 日',
  'edited {when}': '{when}に編集',
  'shared by {name}': '{name} さんが共有',
  'in {folder}': '{folder} 内',
  'Can edit': '編集可能',
  'View only': '閲覧のみ',
  'In folder {folder}': 'フォルダー {folder} 内',
  'Remove from favourites: {title}': 'お気に入りから外す: {title}',
  'Add to favourites: {title}': 'お気に入りに追加: {title}',
  'Actions for {title}': '{title} の操作',
  Restore: '復元',
  'Delete permanently…': '完全に削除…',
  Open: '開く',
  'Make a copy of my own': '自分用にコピーを作成',
  'Remove from my list…': '一覧から外す…',
  'Rename…': '名前を変更…',
  Duplicate: '複製',
  'Move to…': '移動…',
  'Remove from favourites': 'お気に入りから外す',
  'Add to favourites': 'お気に入りに追加',
  'Move to trash': 'ゴミ箱に移動',
  Destination: '移動先',
  'Top level': '最上位',
  'Diagram views': 'ダイアグラムのビュー',
  Folders: 'フォルダー',
  'Hide folders': 'フォルダーを隠す',
  'Show folders': 'フォルダーを表示',
  'New folder': '新規フォルダー',
  'No folders yet. Create one to organise your diagrams.':
    'フォルダーはまだありません。作成してダイアグラムを整理しましょう。',
  'Actions for folder {name}': 'フォルダー {name} の操作',
  'New folder inside…': 'この中に新規フォルダー…',
  'Delete folder…': 'フォルダーを削除…',
  'Start blank or from a template — one for every Mermaid diagram type.':
    '白紙から、またはテンプレートから始めましょう。Mermaid のすべてのダイアグラム種類に用意しています。',
  Close: '閉じる',
  'Search templates': 'テンプレートを検索',
  'Blank diagram': '白紙のダイアグラム',
  'A small flowchart to start from.': '始めるための小さなフローチャート。',
  'No template matches “{query}”.':
    '「{query}」に一致するテンプレートはありません。',
  'Asking {model}…': '{model} に問い合わせ中…',
  '{model} is writing…': '{model} が書いています…',
  'Checking that the diagram draws…': 'ダイアグラムが描画できるか確認中…',
  'It did not draw. Asking {model} to fix it…':
    '描画できませんでした。{model} に修正を依頼中…',
  'Diagram assistant': 'ダイアグラム アシスタント',
  '{n} characters': '{n} 文字',
  Dismiss: '閉じる',
  'Open AI settings': 'AI 設定を開く',
  'Fix the error with AI': 'AI でエラーを修正',
  'Describe a diagram or a change': 'ダイアグラムや変更内容を説明してください',
  'Describe a diagram or a change…': 'ダイアグラムや変更内容を説明…',
  'Model: {model}': 'モデル: {model}',
  'Stop (Esc)': '停止 (Esc)',
  'Ask (Enter)': '質問 (Enter)',
  "Your request and this diagram's code go straight to {provider}, with your key. Enter sends; Shift + Enter starts a new line.":
    'リクエストとこのダイアグラムのコードは、あなたのキーで {provider} に直接送られます。Enter で送信、Shift + Enter で改行します。',
  'The assistant uses your own {provider} API key.':
    'アシスタントはあなた自身の {provider} API キーを使います。',
  'Add it in Settings': '設定で追加',
  Model: 'モデル',
  'AI settings…': 'AI 設定…',
  'Add your {provider} API key in Settings to use the assistant.':
    'アシスタントを使うには、設定で {provider} の API キーを追加してください。',
  'This diagram is too large for the assistant: it writes the whole diagram out again, and this one would not fit in an answer.':
    'このダイアグラムはアシスタントには大きすぎます。アシスタントはダイアグラム全体を書き直すため、回答に収まりません。',
  'Both are empty.': 'どちらも空です。',
  Added: '追加',
  Removed: '削除',
  'Show {n} unchanged lines': '変更のない {n} 行を表示',
  'Changes to the code: {added} added, {removed} removed':
    'コードの変更: 追加 {added}、削除 {removed}',
  '{n} line': '{n} 行',
  '{n} lines': '{n} 行',
  'Review the proposed change': '提案された変更を確認',
  'Close without changing the diagram': 'ダイアグラムを変更せずに閉じる',
  'The diagram has changed since this was asked for. The comparison below is with the diagram as it is now: accepting replaces those newer changes too.':
    '依頼後にダイアグラムが変更されました。下の比較は現在のダイアグラムとのものです。承認すると、新しい変更も置き換えられます。',
  'Mermaid cannot draw this proposal: {error} You can reject it, or accept it and correct the code yourself.':
    'Mermaid はこの提案を描画できません: {error} 却下するか、承認してコードを自分で修正できます。',
  Code: 'コード',
  Preview: 'プレビュー',
  'The diagram as proposed': '提案どおりのダイアグラム',
  'There is nothing to preview: the proposal does not draw.':
    'プレビューできるものがありません。提案は描画できません。',
  'Written by {model} with your key: {in} tokens in, {out} out.':
    '{model} があなたのキーで作成: 入力 {in} トークン、出力 {out}。',
  'This diagram can no longer be edited here, so the proposal cannot be applied.':
    'このダイアグラムはここでは編集できなくなったため、提案を適用できません。',
  Reject: '却下',
  Accept: '承認',
  'Press Escape, then Tab to move focus out of the editor.':
    'Esc を押してから Tab で、エディターの外にフォーカスを移動します。',
  'Diagram canvas': 'ダイアグラムのキャンバス',
  'Rendering…': '描画中…',
  'Nothing to show yet. The diagram appears here as soon as the source is valid.':
    'まだ表示するものがありません。ソースが正しくなるとすぐ、ここにダイアグラムが表示されます。',
  'Drag to pan and scroll to zoom. With the keyboard: arrow keys pan, plus and minus zoom, 0 fits the diagram, 1 shows it at actual size, F toggles full screen.':
    'ドラッグで移動、スクロールで拡大縮小。キーボード: 矢印キーで移動、プラスとマイナスで拡大縮小、0 で全体表示、1 で実寸、F で全画面を切り替えます。',
  'Canvas view': 'キャンバスの表示',
  'Zoom out': '縮小',
  'Zoom {percent}%. Show at actual size': '{percent}%。実寸で表示',
  'Zoom in': '拡大',
  'Fit to screen': '画面に合わせる',
  'Actual size, 1:1': '実寸、1:1',
  'Exit full screen': '全画面を終了',
  'Full screen': '全画面',
  'Back to diagrams shared with you': '共有されたダイアグラムに戻る',
  'Diagram title': 'ダイアグラムのタイトル',
  Status: '状態',
  'Revision {n} of this diagram': 'このダイアグラムの第 {n} 版',
  Rev: '版',
  'Owned by {name}': '所有者: {name}',
  'Shared by {name}': '{name} さんが共有',
  'Diagram appearance': 'ダイアグラムの外観',
  'Diagram theme: {theme}': 'ダイアグラムのテーマ: {theme}',
  'Layout engine': 'レイアウト エンジン',
  'Flow direction': 'フローの方向',
  'Diagram actions': 'ダイアグラムの操作',
  'Switch to the light theme': 'ライトテーマに切り替え',
  'Switch to the dark theme': 'ダークテーマに切り替え',
  'Version history': 'バージョン履歴',
  History: '履歴',
  Share: '共有',
  Export: '書き出し',
  'Loading diagram…': 'ダイアグラムを読み込み中…',
  'Diagram not found': 'ダイアグラムが見つかりません',
  'This diagram does not exist, or you do not have access to it.':
    'このダイアグラムは存在しないか、アクセス権がありません。',
  'Back to your diagrams': 'ダイアグラムに戻る',
  'Could not load the diagram': 'ダイアグラムを読み込めませんでした',
  'Check your connection and try again.':
    '接続を確認して、もう一度お試しください。',
  'This diagram was changed somewhere else — by a collaborator, another tab or an agent — since you opened it. Your edits here have not been saved.':
    '開いた後に、このダイアグラムが別の場所（共同編集者、別のタブ、エージェント）で変更されました。ここでの編集は保存されていません。',
  'Load their version': '相手のバージョンを読み込む',
  'Overwrite with mine': '自分の内容で上書き',
  'This diagram is in the trash and cannot be edited.':
    'このダイアグラムはゴミ箱にあるため編集できません。',
  'Viewing the version from {when} by {name}. Nothing has been changed yet.':
    '{when} の {name} さんのバージョンを表示中です。まだ何も変更されていません。',
  'Back to current': '現在に戻る',
  'Restore this version': 'このバージョンを復元',
  'Mermaid source': 'Mermaid ソース',
  'Hide code panel': 'コードパネルを隠す',
  'Hide code (Ctrl/⌘ + \\)': 'コードを隠す (Ctrl/⌘ + \\)',
  'Line {n}': '{n} 行目',
  'Hide details': '詳細を隠す',
  'Show details': '詳細を表示',
  'Fix with AI': 'AI で修正',
  'Resize code panel': 'コードパネルのサイズを変更',
  'Diagram preview': 'ダイアグラムのプレビュー',
  'Show code (Ctrl/⌘ + \\)': 'コードを表示 (Ctrl/⌘ + \\)',
  'Show code': 'コードを表示',
  'SVG…': 'SVG…',
  'PNG…': 'PNG…',
  'PDF…': 'PDF…',
  'Copy Mermaid code': 'Mermaid コードをコピー',
  'ELK: orthogonal routing, tidier for larger graphs':
    'ELK: 直角の配線。大きなグラフで整然とします',
  'Dagre: the classic Mermaid layout': 'Dagre: Mermaid の定番レイアウト',
  Freagram: 'Freagram',
  Mermaid: 'Mermaid',
  Diagram: 'ダイアグラム',
  'Save now, as a version of its own': '今すぐ独立したバージョンとして保存',
  Redo: 'やり直す',
  View: '表示',
  'Fit the diagram to the screen': 'ダイアグラムを画面に合わせる',
  'Show at actual size': '実寸で表示',
  'Go to the canvas': 'キャンバスへ移動',
  'Go to the code': 'コードへ移動',
  'Export as SVG': 'SVG で書き出し',
  'Export as PNG': 'PNG で書き出し',
  'Export as PDF': 'PDF で書き出し',
  'Copy the Mermaid code': 'Mermaid コードをコピー',
  'Share…': '共有…',
  'Lay out with ELK': 'ELK でレイアウト',
  'Lay out with Dagre': 'Dagre でレイアウト',
  'Flow top to bottom': '上から下へ流す',
  'Flow left to right': '左から右へ流す',
  'Flow bottom to top': '下から上へ流す',
  'Flow right to left': '右から左へ流す',
  Assistant: 'アシスタント',
  'Ask the assistant…': 'アシスタントに質問…',
  'Fix the syntax error with AI': 'AI で構文エラーを修正',
  'Add a participant': '参加者を追加',
  'Add a node': 'ノードを追加',
  'Mermaid code copied': 'Mermaid コードをコピーしました',
  'Could not copy. Select the code and copy it by hand.':
    'コピーできませんでした。コードを選択して手動でコピーしてください。',
  'Live collaboration is not available right now. Your changes are still saved.':
    '現在、リアルタイム共同編集は利用できません。変更は保存されます。',
  'You are offline. Your changes will be saved when you are back online.':
    'オフラインです。オンラインに戻ると変更が保存されます。',
  'Could not save the diagram.': 'ダイアグラムを保存できませんでした。',
  'Could not load the latest version.':
    '最新バージョンを読み込めませんでした。',
  'Could not rename the diagram.': 'ダイアグラムの名前を変更できませんでした。',
  'Could not update the diagram.': 'ダイアグラムを更新できませんでした。',
  'Diagram restored': 'ダイアグラムを復元しました',
  'Could not restore the diagram.': 'ダイアグラムを復元できませんでした。',
  'Export diagram': 'ダイアグラムを書き出し',
  Format: '形式',
  Resolution: '解像度',
  '{width} × {height} pixels': '{width} × {height} ピクセル',
  '— the largest size a browser can produce for this diagram':
    '— このダイアグラムでブラウザーが作れる最大サイズ',
  Background: '背景',
  Transparent: '透明',
  Solid: '塗りつぶし',
  "The page is {size} px and uses the theme's background.":
    'ページは {size} px で、テーマの背景を使います。',
  'Portable text': '互換性の高いテキスト',
  'Draw labels as plain SVG text so the file also opens correctly in design and office tools. Line breaks can differ slightly from the canvas.':
    'ラベルを通常の SVG テキストで描くため、デザインツールやオフィスツールでも正しく開けます。改行位置がキャンバスと少し異なる場合があります。',
  Download: 'ダウンロード',
  SVG: 'SVG',
  'Vector. Stays sharp at any size.': 'ベクター。どのサイズでも鮮明です。',
  PNG: 'PNG',
  'Image. Works everywhere.': '画像。どこでも使えます。',
  PDF: 'PDF',
  'One page, the size of the diagram.': 'ダイアグラムの大きさの 1 ページ。',
  'Close version history': 'バージョン履歴を閉じる',
  'Loading versions': 'バージョンを読み込み中',
  'Could not load the history.': '履歴を読み込めませんでした。',
  Current: '現在',
  'Load older versions': '古いバージョンを読み込む',
  'Could not load older versions.': '古いバージョンを読み込めませんでした。',
  'Could not open that version.': 'そのバージョンを開けませんでした。',
  'Version restored': 'バージョンを復元しました',
  'Could not restore that version.': 'そのバージョンを復元できませんでした。',
  'Also in this diagram': 'このダイアグラムにいる人',
  Editing: '編集中',
  Viewing: '閲覧中',
  '{name} is also here': '{name} さんもここにいます',
  '{a} and {b} are also here': '{a} さんと {b} さんもここにいます',
  '{n} other people are here': '他に {n} 人がここにいます',
  'Connecting…': '接続中…',
  'Offline — reconnecting…': 'オフライン — 再接続中…',
  Saved: '保存済み',
  'Offline — not saved yet': 'オフライン — 未保存',
  'Saving…': '保存中…',
  'Unsaved changes': '未保存の変更',
  'Offline — not saved': 'オフライン — 保存されていません',
  'Changed elsewhere': '別の場所で変更',
  'Not saved': '保存されていません',
  'The code is being changed right now. Try again in a moment.':
    '今まさにコードが変更されています。少ししてからもう一度お試しください。',
  'Text changed': 'テキストを変更しました',
  'Changed to {variant}': '{variant} に変更しました',
  'Added a participant': '参加者を追加しました',
  'Added a node': 'ノードを追加しました',
  'Added a message': 'メッセージを追加しました',
  'Added an edge': 'エッジを追加しました',
  Deleted: '削除しました',
  'Deleted {n} things': '{n} 個を削除しました',
  Grouped: 'グループ化しました',
  Ungrouped: 'グループを解除しました',
  'Drag to connect': 'ドラッグして接続',
  'Text of {name}': '{name} のテキスト',
  'This diagram uses syntax that can only be edited as code.':
    'このダイアグラムはコードでしか編集できない構文を使っています。',
  'Edit the diagram': 'ダイアグラムを編集',
  Select: '選択',
  'Select something in the diagram': 'ダイアグラム内の要素を選択',
  'Edit text': 'テキストを編集',
  'Edit text (Enter, or double-click)':
    'テキストを編集（Enter またはダブルクリック）',
  'Add a connected node': '接続したノードを追加',
  'Add a node connected from this one': 'このノードから接続したノードを追加',
  'Connect to': '接続先',
  Ungroup: 'グループ解除',
  'Ungroup: keep what is inside': 'グループ解除: 中身は残します',
  Group: 'グループ',
  'Put into a group': 'グループにまとめる',
  Delete: '削除',
  'Add participant': '参加者を追加',
  'Add node': 'ノードを追加',
  Shape: '形状',
  'Drawn as': '表示形式',
  'Line style': '線のスタイル',
  'Your agent works on the same diagram':
    'エージェントも同じダイアグラムで作業します',
  'Everything a person can do here, an agent can do through the REST API and the MCP server: list, read, create, change, validate and render diagrams.':
    '人がここでできることはすべて、エージェントも REST API と MCP サーバーでできます。ダイアグラムの一覧、閲覧、作成、変更、検証、描画。',
  'What an agent changes appears in open editors at once':
    'エージェントの変更は、開いているエディターにすぐ反映されます',
  'An agent never overwrites what somebody typed a moment ago':
    '直前に誰かが入力した内容を、エージェントが上書きすることはありません',
  'Each of its changes is a version, signed with the name of its key':
    '変更はすべてバージョンとなり、キーの名前で記録されます',
  'Connect Claude Code, once, in a terminal':
    'Claude Code はターミナルで一度接続するだけ',
  'Cursor, VS Code and other clients are set up from the app, with a key you create there.':
    'Cursor、VS Code などのクライアントは、アプリで作成したキーを使ってアプリから設定します。',
  'Sheet 03 / 04': 'シート 03 / 04',
  'Free, and not a trial': '無料。お試し版ではありません',
  'No paid tier, no limit on diagrams, lines or collaborators. The only limits are there against abuse: 1 MB per diagram, and rate limits.':
    '有料プランはなく、ダイアグラム数・行数・共同編集者数にも制限はありません。あるのは不正利用を防ぐための制限だけです。1 ダイアグラム 1 MB と、リクエスト数の制限。',
  'Start a diagram': 'ダイアグラムを始める',
  'What Freagram costs, and its limits': 'Freagram の料金と制限',
  Item: '項目',
  Limit: '制限',
  Price: '料金',
  Free: '無料',
  Diagrams: 'ダイアグラム',
  'No limit': '制限なし',
  'Lines in a diagram': 'ダイアグラムの行数',
  Collaborators: '共同編集者',
  'Size of one diagram': '1 ダイアグラムのサイズ',
  '1 MB': '1 MB',
  'against abuse': '不正利用対策',
  Requests: 'リクエスト',
  'Rate limited': '回数制限あり',
  'Sheet 04 / 04': 'シート 04 / 04',
  'Freagram, home': 'Freagram ホーム',
  'For agents': 'エージェント向け',
  'Sign in': 'サインイン',
  'Write a diagram, or let your agent draw it':
    'ダイアグラムを書く。エージェントに描かせる。',
  'Freagram turns a few lines of text into a diagram on a live canvas. Change it as code or by pointing at it, together with your team and your AI agents.':
    'Freagram は数行のテキストをライブ キャンバス上のダイアグラムに変えます。チームや AI エージェントと一緒に、コードでも、指し示してでも変更できます。',
  'Order flow': '注文フロー',
  'Drawn by': '作成者',
  'Grace, Agent': 'Grace、エージェント',
  Scale: '縮尺',
  Fit: '全体',
  Sheet: 'シート',
  'Connect an agent': 'エージェントを接続',
  'Spec · order-flow.mmd': '仕様 · order-flow.mmd',
  'A diagram in Freagram: its code and its drawing':
    'Freagram のダイアグラム: コードと図面',
  'A sample sheet. The red cloud is what the agent changed.':
    'サンプルのシート。赤い雲がエージェントの変更箇所です。',
  More: 'その他',
  'Drawing…': '描画中…',
  'Does not draw yet': 'まだ描画できません',
  Drawn: '描画済み',
  'Grace · layer 2': 'Grace · レイヤー 2',
  'Agent · layer 3': 'エージェント · レイヤー 3',
  Reset: 'リセット',
  'Type here': 'ここに入力',
  'The code of the diagram. Change it and the drawing follows.':
    'ダイアグラムのコード。変更すると図面が追従します。',
  'One diagram, three ways to change it': '1 つのダイアグラム、3 つの変え方',
  'As code': 'コードで',
  'A few lines of Mermaid syntax in an editor that completes what you type and marks the line that is wrong. The drawing follows while you write.':
    '入力を補完し、誤っている行に印を付けるエディターで、数行の Mermaid を書くだけ。書いている間に図面が追従します。',
  'Line 4 does not draw yet': '4 行目はまだ描画されません',
  'On the canvas': 'キャンバスで',
  'Click a step to rename it, drag from one step to another to connect them, delete what you select. The code changes with it, and undo covers both.':
    'ステップをクリックして名前を変え、ステップ間をドラッグしてつなぎ、選択したものを削除。コードも一緒に変わり、元に戻すはどちらにも効きます。',
  'Pack the parcel': '荷物を梱包',
  Ship: '発送',
  Together: 'みんなで',
  "Everyone who has the diagram open edits the same document and sees each other's cursor. Share it with a person by email or with anybody by link.":
    'ダイアグラムを開いている全員が同じドキュメントを編集し、互いのカーソルが見えます。メールで個人と、またはリンクで誰とでも共有できます。',
  Grace: 'Grace',
  '2 here now': '2 人が閲覧中',
  'And keep it': '残す',
  'Every change is a version you can go back to. Export as SVG, PNG or PDF.':
    '変更はすべてバージョンになり、いつでも戻れます。SVG、PNG、PDF で書き出せます。',
  'Sample history': '履歴のサンプル',
  By: '作成者',
  When: '日時',
  '2 min ago': '2 分前',
  '10 min ago': '10 分前',
  'Grace and Ada': 'Grace と Ada',
  Yesterday: '昨日',
  'Sheet 02 / 04': 'シート 02 / 04',
  'Forgot your password?': 'パスワードをお忘れですか？',
  'Check your inbox': '受信トレイを確認してください',
  'If an account has this address, we sent it a link to choose a new password. It works once, within an hour.':
    'このアドレスのアカウントがあれば、新しいパスワードを設定するリンクを送りました。リンクは 1 時間以内に 1 回だけ使えます。',
  'Type the email address of your account. We send it a link to choose a new password.':
    'アカウントのメールアドレスを入力してください。新しいパスワードを設定するリンクを送ります。',
  Email: 'メールアドレス',
  'Send the link': 'リンクを送る',
  'Back to signing in': 'サインインに戻る',
  'Choose a new password': '新しいパスワードを設定',
  'Every other session of your account is signed out when you save it.':
    '保存すると、アカウントのほかのセッションはすべてサインアウトされます。',
  'New password': '新しいパスワード',
  'At least {n} characters.': '{n} 文字以上。',
  'Save and sign in': '保存してサインイン',
  'Confirming your address': 'アドレスを確認中',
  'Sign up again': 'もう一度登録する',
  'Send a new link from Settings': '設定から新しいリンクを送る',
  'Your address is confirmed.': 'アドレスが確認されました。',
  'Go to your diagrams': 'ダイアグラムへ移動',
  'One moment…': '少々お待ちください…',
  'This link is not complete. Open it again from the email.':
    'このリンクは不完全です。メールからもう一度開いてください。',
  'This link has expired or was already used. Ask for a new one.':
    'このリンクは期限切れか、すでに使われています。新しいリンクを依頼してください。',
  'Too many attempts. Wait a minute, then try again.':
    '試行回数が多すぎます。1 分待ってから、もう一度お試しください。',
  'Check the fields and try again.':
    '入力内容を確認して、もう一度お試しください。',
  'There is already an account with this email. Sign in instead.':
    'このメールアドレスのアカウントは既にあります。サインインしてください。',
  'Signing up is not available right now. Try again in a few minutes.':
    '現在アカウント登録はご利用いただけません。数分後にもう一度お試しください。',
  'Create an account': 'アカウントを作成',
  'Free, with no limit on diagrams or collaborators.':
    '無料。ダイアグラム数や共同編集者数の制限はありません。',
  'With your username or email, or an account you already have.':
    'ユーザー名かメールアドレス、またはお持ちのアカウントで。',
  'We sent a link to {email}. Follow it to create your account: until then, nothing is saved, and the link expires.':
    '{email} にリンクを送りました。リンクを開くとアカウントが作成されます。それまでは何も保存されず、リンクには有効期限があります。',
  'No email? Look in your spam folder, or sign up again to get a new link.':
    'メールが届かない場合は、迷惑メールフォルダーを確認するか、もう一度登録して新しいリンクを受け取ってください。',
  Username: 'ユーザー名',
  '3 to 30 letters, digits, "_" or "-".': '英数字、「_」、「-」で 3〜30 文字。',
  'Username or email': 'ユーザー名またはメールアドレス',
  Password: 'パスワード',
  'Create account': 'アカウントを作成',
  'Already have an account?': 'アカウントをお持ちですか？',
  'New to Freagram?': 'Freagram は初めてですか？',
  or: 'または',
  'Loading sign-in options': 'サインイン方法を読み込み中',
  'Cannot reach the Freagram API. Check that it is running, then {*}.':
    'Freagram API に接続できません。起動していることを確認してから、{*}。',
  'try again': 'もう一度お試しください',
  'Continue with {provider}': '{provider} で続ける',
  'If the same verified email is used with Google, GitHub and a password, they sign in to the same Freagram account.':
    'Google、GitHub、パスワードで同じ確認済みメールアドレスを使うと、同じ Freagram アカウントにサインインします。',
  'Sheet 00': 'シート 00',
  'Your session expired. Sign in again to continue.':
    'セッションの有効期限が切れました。続けるには再度サインインしてください。',
  'Your account and all of its data have been deleted.':
    'アカウントとそのすべてのデータを削除しました。',
  'That username or email and password do not match.':
    'ユーザー名またはメールアドレスとパスワードが一致しません。',
  'This username is taken. Try another one.':
    'このユーザー名は使われています。別の名前をお試しください。',
  'An email went to this address a short while ago. Look for it, spam included, or try again later.':
    '少し前にこのアドレスへメールを送りました。迷惑メールも含めて確認するか、しばらくしてからもう一度お試しください。',
  'Confirm your email address first: follow the link we sent when you signed up.':
    '先にメールアドレスを確認してください。登録時に送ったリンクを開いてください。',
  'Sign-in was cancelled. Nothing was shared with Freagram.':
    'サインインはキャンセルされました。Freagram には何も共有されていません。',
  'Your email address is not verified with that provider. Verify it there, then try again.':
    'このプロバイダーでメールアドレスが確認されていません。確認してから、もう一度お試しください。',
  'That sign-in attempt expired or was opened in a different browser. Please try again.':
    'サインインの試行が期限切れか、別のブラウザーで開かれました。もう一度お試しください。',
  'The sign-in provider did not answer as expected. Please try again.':
    'サインイン プロバイダーから想定外の応答がありました。もう一度お試しください。',
  'That sign-in method is not enabled on this server.':
    'このサーバーではそのサインイン方法は有効になっていません。',
  'That account is already connected to a different Freagram user.':
    'そのアカウントは既に別の Freagram ユーザーに連携されています。',
  'You already have an account from that provider connected. Disconnect it first to switch.':
    'そのプロバイダーのアカウントは既に連携済みです。切り替えるには、先に連携を解除してください。',
  'Sign-in did not complete. Please try again.':
    'サインインが完了しませんでした。もう一度お試しください。',
  'Page not found': 'ページが見つかりません',
  'That address does not lead anywhere. It may have been moved or deleted.':
    'このアドレスには何もありません。移動または削除された可能性があります。',
  'Not in the set': '図面集にありません',
  'Connected accounts': '連携アカウント',
  'The accounts you can sign in with. Keep at least one connected, unless you can sign in with a password.':
    'サインインに使えるアカウントです。パスワードでサインインできない場合は、少なくとも 1 つを連携したままにしてください。',
  '{provider} is now connected.': '{provider} を連携しました。',
  Connected: '連携済み',
  'since {when}': '{when} から',
  'Not enabled on this server': 'このサーバーでは無効',
  'Not connected': '未連携',
  'Disconnect {provider}': '{provider} の連携を解除',
  Disconnect: '連携を解除',
  'Connect {provider}': '{provider} を連携',
  Connect: '連携',
  'Disconnect {provider}?': '{provider} の連携を解除しますか？',
  'You will no longer be able to sign in to Freagram with {provider}. You can connect it again later.':
    '{provider} で Freagram にサインインできなくなります。後で再び連携できます。',
  '{provider} disconnected': '{provider} の連携を解除しました',
  'AI assistant': 'AI アシスタント',
  'Let an AI model draft and change diagrams for you, with your own API key from the provider you choose. The assistant is the prompt box on the canvas of every diagram you can edit.':
    '選んだプロバイダーのあなた自身の API キーで、AI モデルにダイアグラムの下書きや変更を任せられます。アシスタントは、編集できるすべてのダイアグラムのキャンバスにある入力欄です。',
  Provider: 'プロバイダー',
  'Who answers': '回答するサービス',
  'Key saved': 'キー保存済み',
  'Your {provider} API key': '{provider} API キー',
  'A key is saved in this browser:': 'このブラウザーにキーが保存されています:',
  'Check key': 'キーを確認',
  'Remove key': 'キーを削除',
  'Asking {provider}…': '{provider} に問い合わせ中…',
  'Replace it with another key': '別のキーに置き換える',
  'API key': 'API キー',
  'Create a key in the {*}. What the assistant uses is billed by {provider} to that account.':
    '{*} でキーを作成してください。アシスタントの利用料は {provider} からそのアカウントに請求されます。',
  '(opens in a new tab)': '（新しいタブで開きます）',
  'Save key': 'キーを保存',
  "The key is stored in this browser only. It is never sent to Freagram's servers, and neither are your requests or the model's answers.":
    'キーはこのブラウザーにのみ保存されます。Freagram のサーバーに送られることはなく、リクエストやモデルの回答も同様です。',
  'When you use the assistant, this page sends your request and the Mermaid source of the diagram you are working on straight to {*}, with your key.':
    'アシスタントを使うと、このページはリクエストと作業中のダイアグラムの Mermaid ソースを、あなたのキーで {*} に直接送ります。',
  'Anyone who can use this browser profile can read the key. Remove it when you are done on a computer that is not yours.':
    'このブラウザーのプロファイルを使える人は誰でもキーを読めます。自分のものではないコンピューターでは、使い終わったら削除してください。',
  'Model the assistant uses': 'アシスタントが使うモデル',
  Default: '標準',
  'Another model': '別のモデル',
  'Any model id your key can use.': 'キーで使える任意のモデル ID。',
  'Model id': 'モデル ID',
  'Models your key can use': 'キーで使えるモデル',
  'Show the models your key can use': 'キーで使えるモデルを表示',
  'This browser did not keep the key. Check that it allows this site to store data.':
    'このブラウザーはキーを保存しませんでした。このサイトのデータ保存が許可されているか確認してください。',
  'Key saved in this browser': 'キーをこのブラウザーに保存しました',
  'Key removed from this browser': 'キーをこのブラウザーから削除しました',
  'The key could not be checked.': 'キーを確認できませんでした。',
  'The key works, and can use {model}.': 'キーは有効で、{model} を使えます。',
  'A model id is one word, like {example}: letters, digits, dots, slashes and dashes.':
    'モデル ID は {example} のような 1 語です。英数字、ドット、スラッシュ、ダッシュが使えます。',
  'API keys': 'API キー',
  'Keys let AI agents and scripts work with your diagrams through the REST API and the MCP server, as you. Give each agent its own key, so you can revoke one without disturbing the others.':
    'キーを使うと、AI エージェントやスクリプトが REST API と MCP サーバーを通じて、あなたとしてダイアグラムを扱えます。エージェントごとに別のキーを使えば、他に影響を与えずに 1 つだけ取り消せます。',
  'Your new key “{name}”': '新しいキー「{name}」',
  'Copy it now. This is the only time it is shown — Freagram does not store the key and cannot show it again.':
    '今すぐコピーしてください。表示されるのはこの 1 回だけです。Freagram はキーを保存せず、再表示できません。',
  'Your new API key': '新しい API キー',
  'I have stored it': '保存しました',
  'Create a key': 'キーを作成',
  'e.g. Claude Code on my laptop': '例: ノート PC の Claude Code',
  'What will use this key. Changes it makes show up in version history as “name (API)”.':
    'このキーを使うもの。キーによる変更は、バージョン履歴に「名前 (API)」として表示されます。',
  'What the key may do': 'キーにできること',
  'Your keys': 'あなたのキー',
  'Loading your API keys': 'API キーを読み込み中',
  'Could not load your API keys.': 'API キーを読み込めませんでした。',
  'No keys yet. Without a key, nothing but you in this browser can reach your diagrams.':
    'キーはまだありません。キーがなければ、このブラウザーのあなた以外はダイアグラムにアクセスできません。',
  'created {when}': '{when}に作成',
  'last used {when}': '最終使用 {when}',
  'never used': '未使用',
  'Revoke the key {name}': 'キー {name} を取り消す',
  Revoke: '取り消す',
  'Give the key a name, so you can recognise it later.':
    '後で見分けられるよう、キーに名前を付けてください。',
  'Key copied': 'キーをコピーしました',
  'Could not copy. Select the key and copy it by hand.':
    'コピーできませんでした。キーを選択して手動でコピーしてください。',
  'Revoke “{name}”?': '「{name}」を取り消しますか？',
  'Whatever uses this key stops working immediately. This cannot be undone — you would have to create a new key and set it up again.':
    'このキーを使っているものはすぐに動かなくなります。元に戻せません。新しいキーを作成して設定し直す必要があります。',
  'Revoke key': 'キーを取り消す',
  '“{name}” revoked': '「{name}」を取り消しました',
  'Could not revoke the key.': 'キーを取り消せませんでした。',
  'Choose how Freagram looks on this device. The canvas follows it.':
    'このデバイスでの Freagram の見た目を選びます。キャンバスもこれに合わせます。',
  Theme: 'テーマ',
  'The language of the interface on this device. Diagrams stay as they are written.':
    'このデバイスでの表示言語です。ダイアグラムは書かれたとおりのままです。',
  Light: 'ライト',
  'Bright surfaces': '明るい画面',
  Dark: 'ダーク',
  'Easier on the eyes at night': '夜でも目にやさしい',
  System: 'システム',
  'Follow this device': 'このデバイスに合わせる',
  'Delete account': 'アカウントの削除',
  'Permanently remove your account and everything in it.':
    'アカウントとその中のすべてを完全に削除します。',
  'Deleting your account removes your profile, every diagram and folder you own, their version history, share links and API keys. People you collaborate with lose access to your diagrams.':
    'アカウントを削除すると、プロフィール、所有するすべてのダイアグラムとフォルダー、そのバージョン履歴、共有リンク、API キーが削除されます。共同編集者はあなたのダイアグラムにアクセスできなくなります。',
  'This cannot be undone.': '元に戻せません。',
  'Delete my account…': 'アカウントを削除…',
  'Delete your account?': 'アカウントを削除しますか？',
  'Your account and all of its data will be deleted immediately. This cannot be undone.':
    'アカウントとそのすべてのデータがすぐに削除されます。元に戻せません。',
  'Sign in with your email address or username and a password, as well as with Google or GitHub.':
    'Google や GitHub に加えて、メールアドレスまたはユーザー名とパスワードでもサインインできます。',
  'Change your password': 'パスワードを変更',
  'Set a password': 'パスワードを設定',
  'Your account has no password yet: you sign in with {how}. With one, you can also sign in with {email}.':
    'このアカウントにはまだパスワードがありません。{how} でサインインしています。パスワードを設定すると {email} でもサインインできます。',
  'Google or GitHub': 'Google または GitHub',
  'Current password': '現在のパスワード',
  'Your other sessions are signed out and your API keys are revoked.':
    'ほかのセッションはサインアウトされ、API キーは無効になります。',
  'Change password': 'パスワードを変更',
  'Set password': 'パスワードを設定',
  'Email address': 'メールアドレス',
  Confirmed: '確認済み',
  'Not confirmed': '未確認',
  'Diagrams shared with this address reach your account once you confirm it is yours.':
    'このアドレスが自分のものだと確認すると、このアドレスに共有されたダイアグラムがアカウントに届きます。',
  'Send the confirmation link': '確認リンクを送る',
  'Password changed. Your other sessions are signed out and your API keys are revoked.':
    'パスワードを変更しました。ほかのセッションはサインアウトされ、API キーは無効になりました。',
  'Password set. You can now sign in with it too.':
    'パスワードを設定しました。これでパスワードでもサインインできます。',
  'The current password is not right.': '現在のパスワードが正しくありません。',
  'That is the password you have now. Choose another.':
    'それは今のパスワードです。別のものを選んでください。',
  'A link was sent a moment ago. Wait a minute before asking again.':
    '少し前にリンクを送りました。1 分待ってからもう一度お試しください。',
  'We sent a link to {email}.': '{email} にリンクを送りました。',
  Profile: 'プロフィール',
  'How you appear to people you share diagrams with.':
    'ダイアグラムを共有する相手にどう表示されるか。',
  'Member since {when}.': '{when} から利用。',
  'Member since {when}. Your picture and email come from your sign-in provider.':
    '{when} から利用。写真とメールアドレスはサインイン プロバイダーから取得しています。',
  'Display name': '表示名',
  'Save changes': '変更を保存',
  'Profile updated': 'プロフィールを更新しました',
  Settings: '設定',
  'Settings sections': '設定のセクション',
  'Share “{title}”': '「{title}」を共有',
  'Loading who this diagram is shared with': '共有相手を読み込み中',
  'Could not load who this diagram is shared with.':
    '共有相手を読み込めませんでした。',
  People: 'ユーザー',
  'Email address to invite': '招待するメールアドレス',
  'What the invited person can do': '招待した人にできること',
  Invite: '招待',
  'People you invite get an email with a link, and find the diagram under “Shared with me” — or send them {*}.':
    '招待された人にはリンク付きのメールが届き、「共有されたもの」でダイアグラムを見つけられます。または {*} を送ってください。',
  "the diagram's address": 'ダイアグラムのアドレス',
  'People with access': 'アクセスできるユーザー',
  '{name} (you)': '{name}（あなた）',
  Owner: '所有者',
  'What {name} can do': '{name} さんにできること',
  'Remove {name}': '{name} さんを外す',
  'Invited — gets access on signing in with this address':
    '招待済み — このアドレスでサインインするとアクセスできます',
  'What {email} will be able to do': '{email} にできるようになること',
  'Cancel the invitation for {email}': '{email} への招待を取り消す',
  'Cancel invitation': '招待を取り消す',
  'Share links': '共有リンク',
  'Anyone who has a link can view the diagram, without an account. Commenting or editing through a link requires signing in.':
    'リンクを知っている人は誰でも、アカウントなしでダイアグラムを閲覧できます。リンクからのコメントや編集にはサインインが必要です。',
  'What people with the new link can do': '新しいリンクでできること',
  'When the new link expires': '新しいリンクの有効期限',
  'Expires on a date…': '日付を指定…',
  'Last day the link works': 'リンクが使える最終日',
  'Create link': 'リンクを作成',
  'No links yet. Only the people above can open this diagram.':
    'リンクはまだありません。このダイアグラムを開けるのは上のユーザーだけです。',
  'Expired {when} — no longer works': '{when} に期限切れ — 使えません',
  'Expires {when}': '{when} まで有効',
  'Never expires': '無期限',
  'Can edit link': '編集可能リンク',
  'Can view link': '閲覧可能リンク',
  'Revoke the Can edit link': '編集可能リンクを取り消す',
  'Revoke the Can view link': '閲覧可能リンクを取り消す',
  'Opened in their account by {names}': '自分のアカウントで開いた人: {names}',
  Done: '完了',
  '{name} can now edit this diagram':
    '{name} さんはこのダイアグラムを編集できるようになりました',
  '{name} can now view this diagram':
    '{name} さんはこのダイアグラムを閲覧できるようになりました',
  'Invitation saved. {email} gets access when they sign in.':
    '招待を保存しました。{email} はサインインするとアクセスできます。',
  'Could not invite that person.': 'その人を招待できませんでした。',
  'Could not change what {name} can do.':
    '{name} さんの権限を変更できませんでした。',
  '{name} no longer has access': '{name} さんはアクセスできなくなりました',
  'Could not remove {name}.': '{name} さんを外せませんでした。',
  'Invitation for {email} cancelled': '{email} への招待を取り消しました',
  'Could not create the link.': 'リンクを作成できませんでした。',
  'Revoke this link?': 'このリンクを取り消しますか？',
  'It stops working immediately for everyone who has it':
    'リンクを持つ全員に対して、すぐに使えなくなります',
  'Revoke link': 'リンクを取り消す',
  'Link revoked': 'リンクを取り消しました',
  'Opening the shared diagram…': '共有ダイアグラムを開いています…',
  'This link does not lead anywhere': 'このリンクの先には何もありません',
  'Check that the address is complete — share links are long and easy to cut short.':
    'アドレスが完全か確認してください。共有リンクは長く、途中で切れやすいです。',
  'Go to Freagram': 'Freagram へ移動',
  'This link is no longer active': 'このリンクは無効になりました',
  'It has expired or was switched off by the owner of the diagram. Ask them for a new link.':
    '有効期限が切れたか、ダイアグラムの所有者が無効にしました。新しいリンクを依頼してください。',
  'Could not open the diagram': 'ダイアグラムを開けませんでした',
  'Freagram home': 'Freagram ホーム',
  'Shared for editing': '編集用に共有',
  'Open in the editor': 'エディターで開く',
  'Edit this diagram': 'このダイアグラムを編集',
  'Keep in “Shared with me”': '「共有されたもの」に保存',
  'Sign in to edit': 'サインインして編集',
  'This diagram cannot be drawn right now: its source has an error on line {n}. It may be in the middle of being edited — try again in a moment.':
    'このダイアグラムは現在描画できません。ソースの {n} 行目にエラーがあります。編集中の可能性があります。少ししてからもう一度お試しください。',
  'This diagram cannot be drawn right now: its source has an error. It may be in the middle of being edited — try again in a moment.':
    'このダイアグラムは現在描画できません。ソースにエラーがあります。編集中の可能性があります。少ししてからもう一度お試しください。',
  Reload: '再読み込み',
  'Could not open the diagram.': 'ダイアグラムを開けませんでした。',
  'Could not copy the code.': 'コードをコピーできませんでした。',
  'Skip to content': '本文へスキップ',
  'Freagram — your diagrams': 'Freagram — あなたのダイアグラム',
  Main: 'メイン',
  Commands: 'コマンド',
  'Account menu for {name}': '{name} さんのアカウントメニュー',
  'Can view': '閲覧可能',
  Flowchart: 'フローチャート',
  'Sequence diagram': 'シーケンス図',
  'Class diagram': 'クラス図',
  'State diagram': '状態遷移図',
  'Entity relationship': 'ER 図',
  'Gantt chart': 'ガントチャート',
  'Pie chart': '円グラフ',
  'User journey': 'ユーザージャーニー',
  'Git graph': 'Git グラフ',
  Mindmap: 'マインドマップ',
  Timeline: 'タイムライン',
  'Quadrant chart': '4 象限チャート',
  'Requirement diagram': '要求図',
  'C4 diagram': 'C4 図',
  'Sankey diagram': 'サンキー図',
  'XY chart': 'XY チャート',
  'Block diagram': 'ブロック図',
  'Packet diagram': 'パケット図',
  'Architecture diagram': 'アーキテクチャ図',
  'Kanban board': 'カンバンボード',
  'Radar chart': 'レーダーチャート',
  Treemap: 'ツリーマップ',
  'Ishikawa (fishbone)': '石川図（特性要因図）',
  'Use case diagram': 'ユースケース図',
  'Event model': 'イベントモデル',
  'Venn diagram': 'ベン図',
  'Tree view': 'ツリー表示',
  'Wardley map': 'ワードリーマップ',
  'Cynefin framework': 'Cynefin フレームワーク',
  'Railroad diagram': '鉄道図（構文図）',
  'Swimlane diagram': 'スイムレーン図',
  ZenUML: 'ZenUML',
  'Top to bottom': '上から下',
  'Left to right': '左から右',
  'Bottom to top': '下から上',
  'Right to left': '右から左',
  'Read diagrams': 'ダイアグラムの閲覧',
  'Create and change diagrams': 'ダイアグラムの作成と変更',
  'List, search, open, validate and render diagrams and folders.':
    'ダイアグラムとフォルダーの一覧、検索、表示、検証、描画。',
  'Create, edit, move, delete and restore diagrams and folders.':
    'ダイアグラムとフォルダーの作成、編集、移動、削除、復元。',
  Rectangle: '長方形',
  Rounded: '角丸',
  Pill: 'ピル型',
  Decision: '判断',
  Circle: '円',
  Hexagon: '六角形',
  Database: 'データベース',
  Subprocess: 'サブプロセス',
  'Input / output': '入力 / 出力',
  Trapezoid: '台形',
  'Double circle': '二重円',
  Flag: '旗',
  Arrow: '矢印',
  Line: '線',
  'Dotted arrow': '点線の矢印',
  'Thick arrow': '太い矢印',
  Box: 'ボックス',
  Person: '人物',
  'Dashed arrow (reply)': '破線の矢印（応答）',
  'Open arrow (async)': '開いた矢印（非同期）',
  'Dashed open arrow': '破線の開いた矢印',
  'Cross (lost)': 'バツ（消失）',
  'Dashed line': '破線',
  Neutral: 'ニュートラル',
  Forest: 'フォレスト',
  Neo: 'Neo',
  'Neo dark': 'Neo ダーク',
  Redux: 'Redux',
  'Redux dark': 'Redux ダーク',
  'Redux colour': 'Redux カラー',
  'Redux dark colour': 'Redux ダーク カラー',
  Tidewater: 'Tidewater',
  Blueline: 'Blueline',
  Blueprint: 'Blueprint',
  Ember: 'Ember',
  Graphite: 'Graphite',
  'List your diagrams, or the ones shared with you, by folder.':
    'あなたのダイアグラム、または共有されたダイアグラムをフォルダーごとに一覧表示します。',
  'Find diagrams by words in their title or Mermaid code.':
    'タイトルや Mermaid コードの言葉でダイアグラムを探します。',
  'Read a diagram: its Mermaid code, version and settings.':
    'ダイアグラムを読みます。Mermaid コード、バージョン、設定。',
  'Create a new diagram from Mermaid code.':
    'Mermaid コードから新しいダイアグラムを作成します。',
  "Replace a diagram's Mermaid code, safely: never overwrites someone else's newer edit.":
    'ダイアグラムの Mermaid コードを安全に置き換えます。他の人の新しい編集を上書きすることはありません。',
  "Change a diagram's title.": 'ダイアグラムのタイトルを変更します。',
  'File a diagram in a folder, or back at the top level.':
    'ダイアグラムをフォルダーに、または最上位に戻して整理します。',
  'Move a diagram to the trash (restorable for 30 days).':
    'ダイアグラムをゴミ箱に移動します（30 日間は復元可能）。',
  'Take a diagram back out of the trash.': 'ダイアグラムをゴミ箱から戻します。',
  'List your folders and how they nest.':
    'フォルダーとその入れ子関係を一覧表示します。',
  'Create a folder, optionally inside another one.':
    'フォルダーを作成します。別のフォルダーの中にも作れます。',
  'Check Mermaid code and get the line of the first error.':
    'Mermaid コードを検証し、最初のエラーの行を返します。',
  'Get a picture (PNG or SVG) of a diagram or of Mermaid code.':
    'ダイアグラムまたは Mermaid コードの画像（PNG または SVG）を取得します。',
  "List a diagram's past versions, or read one of them.":
    'ダイアグラムの過去のバージョンを一覧表示、またはその 1 つを読みます。',
  'Make a past version current again (as a new version).':
    '過去のバージョンを（新しいバージョンとして）現在のものに戻します。',
  'Create a link that shows a diagram to anyone who has it.':
    'リンクを持つ誰にでもダイアグラムを見せるリンクを作成します。',
  Moved: '移動しました',
  'Put back in place': '元の位置に戻す',
  'Put back where it was drawn': '描かれた位置に戻す',
  'Drag a node or a group to move it, or a line once it is selected; Shift and an arrow key moves what is selected.':
    'ノードやグループはドラッグで移動できます。線は選択してからドラッグします。Shift と矢印キーで選択中のものを動かせます。',
  'New participant': '新しい参加者',
  'New node': '新しいノード',
  Message: 'メッセージ',
  '{n} selected': '{n} 個選択中',
  'Connect to… (or drag from a handle on the participant)':
    '接続先…（または参加者のハンドルからドラッグ）',
  'Connect to… (or drag from a handle on the group)':
    '接続先…（またはグループのハンドルからドラッグ）',
  'Connect to… (or drag from a handle on the node)':
    '接続先…（またはノードのハンドルからドラッグ）',
  'Node “{text}”': 'ノード「{text}」',
  'Edge “{text}” from “{from}” to “{to}”':
    '「{from}」から「{to}」への線「{text}」',
  'Edge from “{from}” to “{to}”': '「{from}」から「{to}」への線',
  'Group “{text}”': 'グループ「{text}」',
  'Only nodes can be put into a group.':
    'グループに入れられるのはノードだけです。',
  'That cannot be done to this part of a flowchart.':
    'フローチャートのこの部分にはその操作はできません。',
  'That change could not be written into the code.':
    'その変更をコードに書き込めませんでした。',
  'Participant “{text}”': '参加者「{text}」',
  'Message “{text}” between “{from}” and “{to}”':
    '「{from}」と「{to}」の間のメッセージ「{text}」',
  'Message “{text}” from “{from}” to “{to}”':
    '「{from}」から「{to}」へのメッセージ「{text}」',
  'Note “{text}”': 'メモ「{text}」',
  'Sequence diagrams have no groups to edit here.':
    'シーケンス図にはここで編集できるグループがありません。',
  'That cannot be done to this part of a sequence diagram.':
    'シーケンス図のこの部分にはその操作はできません。',
  'That node is no longer in the diagram.':
    'そのノードはもうダイアグラムにありません。',
  'A node needs some text.': 'ノードにはテキストが必要です。',
  'That is not a shape to choose.': 'それは選べる形ではありません。',
  'One of the two is no longer in the diagram.':
    '2 つのうち 1 つがもうダイアグラムにありません。',
  'That edge is no longer in the diagram.':
    'その線はもうダイアグラムにありません。',
  'Select the nodes to group first.':
    '先にグループにするノードを選択してください。',
  'These nodes are in different groups. Ungroup them first, or pick nodes from one group.':
    'これらのノードは別々のグループにあります。先にグループを解除するか、1 つのグループからノードを選んでください。',
  'That group is no longer in the diagram.':
    'そのグループはもうダイアグラムにありません。',
  'A group needs a title.': 'グループにはタイトルが必要です。',
  'That participant is no longer in the diagram.':
    'その参加者はもうダイアグラムにいません。',
  'A participant needs a name.': '参加者には名前が必要です。',
  "That name has characters a participant's name cannot have. Try letters, digits and spaces.":
    'その名前には参加者名に使えない文字が含まれています。文字、数字、スペースを使ってください。',
  'This participant has a look set in the code.':
    'この参加者の見た目はコードで設定されています。',
  'That message is no longer in the diagram.':
    'そのメッセージはもうダイアグラムにありません。',
  'That note is no longer in the diagram.':
    'そのメモはもうダイアグラムにありません。',
  'A note needs some text.': 'メモにはテキストが必要です。',
  'Steps, decisions and the paths between them.':
    '手順、分岐、そしてその間の経路。',
  'Request flow': 'リクエストの流れ',
  'Who talks to whom, and in what order.':
    '誰が誰と、どの順番でやり取りするか。',
  'Saving a diagram': 'ダイアグラムの保存',
  'Types, their members and how they relate.':
    '型、そのメンバー、そして型同士の関係。',
  'Domain model': 'ドメインモデル',
  'The states something can be in and what moves it on.':
    'ものが取りうる状態と、次へ進めるきっかけ。',
  'Document lifecycle': 'ドキュメントのライフサイクル',
  'Tables, columns and the relationships between them.':
    'テーブル、列、そしてその間の関係。',
  'Data model': 'データモデル',
  'A schedule: tasks, durations and dependencies.':
    'スケジュール：タスク、期間、依存関係。',
  'Launch plan': 'リリース計画',
  'How a whole divides into parts.': '全体がどのように分かれているか。',
  'Where the time goes': '時間の使いみち',
  'The steps a person takes and how each one feels.':
    '人がたどる手順と、それぞれの感じ方。',
  'A first diagram': 'はじめてのダイアグラム',
  'Commits, branches and merges.': 'コミット、ブランチ、マージ。',
  'Release branches': 'リリースブランチ',
  'Ideas branching out from a central topic.':
    '中心のテーマから枝分かれするアイデア。',
  'Product map': 'プロダクトマップ',
  'Events in the order they happen.': '起きた順に並べた出来事。',
  'Project milestones': 'プロジェクトのマイルストーン',
  'Items placed on two axes, in four quadrants.':
    '2 つの軸と 4 つの象限に配置した項目。',
  'Feature prioritisation': '機能の優先順位付け',
  'Requirements and the elements that satisfy them.':
    '要件と、それを満たす要素。',
  'Product requirements': 'プロダクト要件',
  'C4 context': 'C4 コンテキスト',
  'A system, its users and the systems around it.':
    'システム、その利用者、周囲のシステム。',
  'System context': 'システムコンテキスト',
  'Flows between stages, sized by quantity.':
    '段階間の流れを量に応じた太さで。',
  'Sign-up funnel': '登録ファネル',
  'Bars and lines on a pair of axes.': '2 本の軸上の棒と線。',
  'Diagrams per month': '月ごとのダイアグラム数',
  'Blocks arranged on a grid, with links.':
    'グリッドに並べたブロックとそのつながり。',
  'System blocks': 'システムブロック',
  'The bit layout of a network packet or binary format.':
    'ネットワークパケットやバイナリ形式のビット配置。',
  'Message frame': 'メッセージフレーム',
  'Services, groups and how they connect.':
    'サービス、グループ、そしてそのつながり。',
  'Service architecture': 'サービスアーキテクチャ',
  'Work items moving through columns.': '列を移動していく作業項目。',
  'Team board': 'チームボード',
  'Several measures compared around a circle.': '円の周りで比べる複数の指標。',
  'Release comparison': 'リリースの比較',
  'Nested rectangles sized by value.': '値に応じた大きさの入れ子の長方形。',
  'Storage breakdown': 'ストレージの内訳',
  'Possible causes of a problem, grouped by category.':
    '問題の考えられる原因をカテゴリ別に。',
  'Slow page load': 'ページの読み込みが遅い',
  'Actors and the things they can do.':
    'アクターと、そのアクターにできること。',
  'Use cases': 'ユースケース',
  'Screens, commands, events and read models over time.':
    '時間に沿った画面、コマンド、イベント、リードモデル。',
  'Sharing a diagram': 'ダイアグラムの共有',
  'Sets and where they overlap.': '集合と、その重なり。',
  'A good diagram tool': 'よいダイアグラムツール',
  'A file or folder hierarchy.': 'ファイルやフォルダの階層。',
  'Repository layout': 'リポジトリの構成',
  'A value chain plotted against evolution.':
    '進化の度合いに沿って描いたバリューチェーン。',
  'Diagramming service': 'ダイアグラムサービス',
  'Sorting problems by how predictable they are.':
    '予測しやすさで問題を分類する。',
  'Triage for incoming work': '届いた仕事の振り分け',
  'A grammar drawn as tracks (EBNF).': '線路のように描いた文法（EBNF）。',
  'Version number grammar': 'バージョン番号の文法',
  'A flow split into lanes by who does each step.':
    '担当者ごとのレーンに分けた流れ。',
  'Review workflow': 'レビューの流れ',
  Start: '開始',
  'Do the thing': '実行する',
  'Skip it': 'スキップ',
  Yes: 'はい',
  No: 'いいえ',
  'Request received': 'リクエスト受信',
  'Signed in?': 'サインイン済み？',
  'Load diagram': 'ダイアグラムを読み込む',
  'Redirect to sign-in': 'サインインへ移動',
  'Render on canvas': 'キャンバスに描画',
  User: 'ユーザー',
  'Web app': 'Web アプリ',
  'Edit diagram': 'ダイアグラムを編集',
  'Save new version': '新しいバージョンを保存',
  Updated: '更新済み',
  'Conflicting edits return 409': '競合する編集には 409 を返す',
  submit: '提出',
  'request changes': '修正を依頼',
  approve: '承認',
  publish: '公開',
  'reviewer opens': 'レビュアーが開く',
  'Product launch': 'プロダクトのリリース',
  Design: 'デザイン',
  Research: '調査',
  Wireframes: 'ワイヤーフレーム',
  Build: '開発',
  Backend: 'バックエンド',
  Frontend: 'フロントエンド',
  Launch: 'リリース',
  Beta: 'ベータ',
  'Public release': '一般公開',
  Building: '開発',
  Reviewing: 'レビュー',
  Meetings: '会議',
  Planning: '計画',
  Support: 'サポート',
  'Getting started': 'はじめに',
  'Pick a template': 'テンプレートを選ぶ',
  'Write Mermaid': 'Mermaid を書く',
  'See it render live': 'その場で描画を見る',
  Sharing: '共有',
  'Invite a teammate': 'チームメイトを招待',
  'Edit together': '一緒に編集',
  Visitor: '訪問者',
  Author: '作成者',
  Teammate: 'チームメイト',
  Editor: 'エディタ',
  'Code panel': 'コードパネル',
  'Live canvas': 'ライブキャンバス',
  'Visual editing': 'ビジュアル編集',
  Collaboration: '共同編集',
  'Live cursors': 'ライブカーソル',
  Agents: 'エージェント',
  Foundation: '基盤',
  'Week 1': '第 1 週',
  'Week 2': '第 2 週',
  'Week 3': '第 3 週',
  'Week 4': '第 4 週',
  'Week 5': '第 5 週',
  'Week 6': '第 6 週',
  Workspace: 'ワークスペース',
  'Sign-in': 'サインイン',
  Sessions: 'セッション',
  Product: 'プロダクト',
  Dashboard: 'ダッシュボード',
  Reach: '広がり',
  'Agent API': 'エージェント API',
  'Low effort': '手間が少ない',
  'High effort': '手間が多い',
  'Low impact': '効果が小さい',
  'High impact': '効果が大きい',
  'Plan carefully': '慎重に計画',
  'Do first': '最初にやる',
  'Maybe later': 'あとで検討',
  Reconsider: '再検討',
  'Live preview': 'ライブプレビュー',
  'Visual editor': 'ビジュアルエディタ',
  'Custom fonts': 'カスタムフォント',
  'Plugin system': 'プラグイン機構',
  'Users can create any number of diagrams':
    'ユーザーはダイアグラムをいくつでも作れる',
  'Agents can do everything a person can':
    'エージェントは人ができることをすべてできる',
  'System context for Freagram': 'Freagram のシステムコンテキスト',
  'Writes and shares diagrams': 'ダイアグラムを書いて共有する',
  'AI agent': 'AI エージェント',
  'Creates and edits diagrams through the API':
    'API でダイアグラムを作成・編集する',
  'Mermaid diagramming with real-time collaboration':
    'リアルタイム共同編集ができる Mermaid ダイアグラム',
  'Identity provider': 'ID プロバイダー',
  'Google or GitHub sign-in': 'Google または GitHub でサインイン',
  'Edits diagrams in': 'ダイアグラムを編集',
  Calls: '呼び出す',
  'Authenticates with': '認証に使う',
  'Diagrams created per month': '月ごとに作成されたダイアグラム',
  Browser: 'ブラウザ',
  Renderer: 'レンダラー',
  Version: 'バージョン',
  Type: '種類',
  Length: '長さ',
  'Sequence number': 'シーケンス番号',
  Checksum: 'チェックサム',
  'Payload (variable)': 'ペイロード (可変)',
  Backlog: 'バックログ',
  'More diagram themes': 'ダイアグラムのテーマを増やす',
  'In progress': '進行中',
  'Visual editor for sequence diagrams': 'シーケンス図のビジュアルエディタ',
  'In review': 'レビュー中',
  'PDF export': 'PDF 書き出し',
  Speed: '速さ',
  'Ease of use': '使いやすさ',
  Themes: 'テーマ',
  'This release': '今回のリリース',
  'Last release': '前回のリリース',
  Storage: 'ストレージ',
  Flowcharts: 'フローチャート',
  Sequence: 'シーケンス',
  Class: 'クラス',
  Versions: 'バージョン',
  Exports: '書き出し',
  'Large bundle': '大きなバンドル',
  'Unoptimised images': '最適化されていない画像',
  'Slow queries': '遅いクエリ',
  'No caching': 'キャッシュなし',
  Network: 'ネットワーク',
  'High latency': '高いレイテンシ',
  'No compression': '圧縮なし',
  Process: 'プロセス',
  'No performance budget': 'パフォーマンス予算なし',
  Viewer: '閲覧者',
  'Create a diagram': 'ダイアグラムを作成',
  'Edit a diagram': 'ダイアグラムを編集',
  'Share a diagram': 'ダイアグラムを共有',
  'View a diagram': 'ダイアグラムを見る',
  'What makes a good diagram tool': 'よいダイアグラムツールの条件',
  'Pleasant to use together': '一緒に使って心地よい',
  'Works with agents': 'エージェントと連携できる',
  'Fits in a pipeline': 'パイプラインに組み込める',
  'The goal': '目指すところ',
  'Explore with a prototype': 'プロトタイプで探る',
  'Run a small experiment': '小さな実験をする',
  'Ask a specialist': '専門家に聞く',
  'Analyse the data': 'データを分析する',
  'Follow the checklist': 'チェックリストに従う',
  'Apply the known fix': '既知の対処を適用する',
  'Stabilise first': 'まず安定させる',
  'Break the problem down': '問題を分解する',
  'Version number': 'バージョン番号',
  'Draft diagram': 'ダイアグラムの下書き',
  Revise: '修正',
  Review: 'レビュー',
  'Validate syntax': '構文を検証',
  Valid: '有効',
  Errors: 'エラー',
  'Changes requested': '修正の依頼',
  'Untitled diagram': '無題のダイアグラム',
  'User guide — Freagram': 'ユーザーガイド — Freagram',
  'Keyboard shortcuts — Freagram': 'キーボードショートカット — Freagram',
  Help: 'ヘルプ',
  'Keyboard shortcuts': 'キーボードショートカット',
  Shortcuts: 'ショートカット',
  'Use the light theme': 'ライトテーマを使う',
  'Use the dark theme': 'ダークテーマを使う',
  'Follow this device’s theme': 'このデバイスのテーマに合わせる',
  'AI assistant settings': 'AI アシスタントの設定',
  'Keyboard shortcut settings': 'キーボードショートカットの設定',
  'Press the new keys… (Esc to cancel)':
    '新しいキーを押してください…（Esc でキャンセル）',
  'No shortcut': 'ショートカットなし',
  'Change the keys for “{action}”': '「{action}」のキーを変更',
  'Listening…': '入力待ち…',
  'Remove the keys for “{action}”': '「{action}」のキーを削除',
  'Put back the keys for “{action}”': '「{action}」のキーを元に戻す',
  'Same keys as “{action}”: only one of them will work.':
    '「{action}」と同じキーです。どちらか一方しか動作しません。',
  Always: '常に有効',
  'These keys cannot be changed.': 'これらのキーは変更できません。',
  'Work without reaching for the mouse. You can change any of these keys.':
    'マウスに手を伸ばさずに作業できます。どのキーも変更できます。',
  'Open the user guide': 'ユーザーガイドを開く',
  'Change shortcuts': 'ショートカットを変更',
  'Editing on the canvas': 'キャンバスでの編集',
  'When the diagram has the focus (click on it first).':
    'ダイアグラムにフォーカスがあるとき（先にクリックしてください）。',
  Shapes: '形',
  'Give the selected node a shape.': '選択中のノードに形を付けます。',
  'Moving around': '移動と表示',
  'Zoom and fit the drawing, when it has the focus.':
    '描画にフォーカスがあるとき、ズームや全体表示をします。',
  'Anywhere in the editor, even while typing code.':
    'エディタ内のどこでも。コード入力中でも使えます。',
  Everywhere: 'どこでも',
  'On any page, when you are not typing.': '入力中でなければ、どのページでも。',
  'Add a node connected from the selected one':
    '選択中のノードからつながるノードを追加',
  'Edit the text of what is selected': '選択中のもののテキストを編集',
  'Connect the selected one to…': '選択中のものを接続…',
  'Choose a shape or line style': '形または線のスタイルを選ぶ',
  'Select everything': 'すべて選択',
  'Select the next thing': '次のものを選択',
  'Select the previous thing': '前のものを選択',
  'Put the selection into a group': '選択をグループにまとめる',
  'Delete what is selected': '選択中のものを削除',
  'Select nothing': '選択を解除',
  'Fit the drawing to the window': '描画をウィンドウに合わせる',
  'Actual size': '実寸',
  'Save a version now': '今すぐバージョンを保存',
  'Show or hide the code': 'コードの表示／非表示',
  'Clear the whole diagram': 'ダイアグラムをすべて消去',
  'Show or hide the version history': 'バージョン履歴の表示／非表示',
  'Show the keyboard shortcuts': 'キーボードショートカットを表示',
  'New diagram (on the diagrams page)':
    '新規ダイアグラム（ダイアグラム一覧で）',
  'Move what is selected': '選択中のものを移動',
  'Pan the drawing': '描画をスクロール',
  'Select more than one': '複数選択',
  'Empty diagram': '空のダイアグラム',
  'Nothing on it at all: a flowchart to fill from scratch.':
    '何も描かれていません。ゼロから作るフローチャートです。',
  'Clear all': 'すべて消去',
  'Clear the whole diagram?': 'ダイアグラムをすべて消去しますか？',
  'Every node, line, label and group goes, for everyone editing it. Undo (Ctrl/⌘ + Z) or the version history brings it back.':
    'すべてのノード、線、ラベル、グループが、編集中の全員の画面から消えます。元に戻す（Ctrl/⌘ + Z）かバージョン履歴で復元できます。',
  'Freagram turns text into diagrams. You write Mermaid code (or draw on the canvas), and the picture updates as you go.':
    'Freagram はテキストをダイアグラムに変えます。Mermaid コードを書く（またはキャンバスに描く）と、図がその場で更新されます。',
  'Press “New diagram” on the diagrams page and pick a starting point: a template for any kind of Mermaid diagram, a small starter flowchart, or an empty diagram.':
    'ダイアグラム一覧で「新規ダイアグラム」を押し、出発点を選びます。あらゆる種類の Mermaid ダイアグラムのテンプレート、小さなフローチャート、または空のダイアグラムから選べます。',
  'Templates in your language': 'あなたの言語のテンプレート',
  'Templates and starter diagrams are written in the language you chose for Freagram, so the labels on a new diagram are ready to read.':
    'テンプレートと初期ダイアグラムは Freagram で選んだ言語で書かれるので、新しいダイアグラムのラベルはすぐに読めます。',
  'Everything is saved for you': 'すべて自動で保存',
  'Changes are saved automatically a moment after you stop typing. The status next to the title tells you when everything is saved.':
    '入力を止めると少しして変更が自動保存されます。タイトル横の表示で保存状況がわかります。',
  'Choose your language': '言語を選ぶ',
  'Freagram is available in English, Japanese, Chinese, Korean and Spanish. Change it in Settings → Appearance.':
    'Freagram は英語、日本語、中国語、韓国語、スペイン語で使えます。設定 → 表示で変更できます。',
  'Appearance settings': '表示の設定',
  'Your diagrams': 'あなたのダイアグラム',
  'The diagrams page keeps your work organised and easy to find.':
    'ダイアグラム一覧で作品を整理し、すぐに見つけられます。',
  Previews: 'プレビュー',
  'Each card shows a small picture of the diagram, so you can recognise it at a glance. A diagram that cannot be drawn shows its first lines of code instead.':
    '各カードにダイアグラムの小さな絵が表示されるので、一目で見分けられます。描画できないダイアグラムはコードの最初の数行を表示します。',
  'Create folders in the sidebar, then drag a diagram onto a folder, or use “Move to…” in its menu. Folders can hold other folders.':
    'サイドバーでフォルダを作り、ダイアグラムをフォルダにドラッグするか、メニューの「移動…」を使います。フォルダの中にフォルダも作れます。',
  'Click the star on a diagram to keep it in Favourites, one click away in the sidebar.':
    'ダイアグラムの星をクリックするとお気に入りに入り、サイドバーからワンクリックで開けます。',
  'Search, sort and view': '検索・並べ替え・表示',
  'Search by title or by text in the code, sort by last edited, newest, oldest or title, and switch between a grid and a list.':
    'タイトルやコード内のテキストで検索し、最終編集・新しい順・古い順・タイトル順で並べ替え、グリッドとリストを切り替えられます。',
  'A diagram you delete goes to the Trash for 30 days. Restore it from there, or delete it for good.':
    '削除したダイアグラムは 30 日間ゴミ箱に入ります。そこから復元するか、完全に削除できます。',
  'Diagrams other people shared with you are listed under “Shared with me”. Make a copy of your own if you want to change one freely.':
    '他の人から共有されたダイアグラムは「共有されたもの」に表示されます。自由に変更したいときは自分用のコピーを作りましょう。',
  'The editor': 'エディタ',
  'The code is on the left and the drawing on the right. Both always show the same diagram.':
    '左がコード、右が描画です。どちらも常に同じダイアグラムを表します。',
  'Write Mermaid code': 'Mermaid コードを書く',
  'Type in the code panel and the drawing follows. Suggestions appear as you type; press Enter to take one.':
    'コードパネルに入力すると描画が追従します。入力中に候補が表示され、Enter で採用できます。',
  'Fix mistakes quickly': '間違いをすばやく修正',
  'When the code has an error, a message under the code says what is wrong. Click the line number to jump to it.':
    'コードにエラーがあると、コードの下に原因が表示されます。行番号をクリックするとその行へ移動します。',
  'Make room': 'スペースを広げる',
  'Drag the border between code and drawing to resize them, or hide the code to give the drawing the whole window.':
    'コードと描画の境界をドラッグして大きさを変えるか、コードを隠して描画をウィンドウいっぱいに表示します。',
  'Click the title at the top of the editor to change it.':
    'エディタ上部のタイトルをクリックすると変更できます。',
  'Removes every node, line and label at once, keeping only the diagram type. You are asked first, and Undo brings everything back.':
    'ダイアグラムの種類だけを残して、すべてのノード、線、ラベルを一度に削除します。実行前に確認があり、元に戻すで復元できます。',
  'Undo and redo': '元に戻す・やり直す',
  'Undo works for everything, whether you typed it or changed it on the canvas.':
    '元に戻すは、入力した変更にもキャンバスでの変更にも使えます。',
  'Flowcharts, sequence diagrams and ER diagrams can also be edited directly on the drawing, with the toolbar above it. Every change is written into the code for you.':
    'フローチャート、シーケンス図、ER図は、上部のツールバーを使って描画上で直接編集することもできます。変更はすべて自動でコードに書き込まれます。',
  'Click a node, line or group to select it. Hold Shift to select more than one, or use the Select menu in the toolbar.':
    'ノード、線、グループをクリックすると選択できます。Shift を押しながらで複数選択、またはツールバーの選択メニューを使います。',
  'Add nodes': 'ノードを追加',
  'Press “Add node” to place a new node. With a node selected, “Add a connected node” adds one already linked to it.':
    '「ノードを追加」で新しいノードを置きます。ノードを選択中なら「接続したノードを追加」で、つながったノードを追加できます。',
  'Double-click something, or select it and press Enter, to change its text. Enter saves it, Escape cancels.':
    'ダブルクリックするか、選択して Enter を押すとテキストを変更できます。Enter で確定、Esc でキャンセルです。',
  'Shapes and line styles': '形と線のスタイル',
  'Open the shape menu to see each shape drawn next to its name: rectangle, decision, database and more. For lines, choose arrows, dotted or thick lines.':
    '形メニューを開くと、長方形、判断、データベースなど、各形の絵が名前の横に表示されます。線には矢印、点線、太線を選べます。',
  'Drag from one of the small handles on the edge of a node to another node, or choose “Connect to…” from the toolbar.':
    'ノードの端にある小さなハンドルから別のノードへドラッグするか、ツールバーの「接続先…」を選びます。',
  'Move things around': '自由に動かす',
  'Drag nodes, lines and groups to where you want them; lines stay attached. Shift and an arrow key moves the selection a little. “Put back in place” returns it to where Mermaid drew it.':
    'ノード、線、グループを好きな場所へドラッグできます。線はつながったままです。Shift と矢印キーで選択中のものを少し動かせます。「元の位置に戻す」で Mermaid が描いた位置に戻ります。',
  Groups: 'グループ',
  'Select nodes and press “Group” to put them in a box with a title. “Ungroup” takes the box away and keeps what was inside.':
    'ノードを選んで「グループ」を押すと、タイトル付きの枠にまとめられます。「グループ解除」で枠を外し、中身は残ります。',
  'Select what you want to remove and press Delete.':
    '削除したいものを選んで Delete キーを押します。',
  'Moving around the drawing': '描画内の移動',
  'Big diagrams are easy to explore.': '大きなダイアグラムも楽に見て回れます。',
  Zoom: 'ズーム',
  'Scroll the mouse wheel over the drawing, pinch on a trackpad, or use the buttons in the corner of the canvas.':
    '描画の上でマウスホイールを回すか、トラックパッドでピンチするか、キャンバスの隅のボタンを使います。',
  Pan: 'パン',
  'Drag an empty part of the canvas, or use the arrow keys.':
    'キャンバスの空いている所をドラッグするか、矢印キーを使います。',
  'Fit and actual size': '全体表示と実寸',
  'Fit shows the whole diagram in the window; 1:1 shows it at its real size.':
    '全体表示はダイアグラム全体をウィンドウに収め、1:1 は実際の大きさで表示します。',
  'Show only the drawing, using the whole screen.':
    '画面全体を使って描画だけを表示します。',
  'Look and layout': '見た目とレイアウト',
  'Change how a diagram looks without touching its content.':
    '内容に触れずにダイアグラムの見た目を変えられます。',
  'Diagram theme': 'ダイアグラムのテーマ',
  'Pick a theme from the palette button above the drawing. The theme is saved with the diagram and used in exports.':
    '描画の上にあるパレットボタンからテーマを選びます。テーマはダイアグラムと一緒に保存され、書き出しにも使われます。',
  'For flowcharts, class, state and similar diagrams, choose between Dagre and ELK to arrange the drawing in different ways.':
    'フローチャート、クラス図、状態図などでは、Dagre と ELK を切り替えて異なる配置にできます。',
  'Flowcharts can run top to bottom, bottom to top, left to right or right to left.':
    'フローチャートは上から下、下から上、左から右、右から左の向きにできます。',
  'Light and dark': 'ライトとダーク',
  'Switch the whole app between light and dark with the sun and moon button, or follow your device in Settings.':
    '太陽と月のボタンでアプリ全体をライトとダークで切り替えるか、設定でデバイスに合わせます。',
  'Working together': '共同作業',
  'Share a diagram and edit it at the same time as others, like a shared document.':
    'ダイアグラムを共有し、共有ドキュメントのように他の人と同時に編集できます。',
  'Press Share to invite people by email, and decide whether each person can edit or only view. You can also create a link that anyone can open.':
    '「共有」を押してメールで招待し、各人が編集できるか閲覧のみかを決めます。誰でも開けるリンクも作れます。',
  'Live editing': 'リアルタイム編集',
  'Everyone’s changes appear for everyone at once, in the code and on the canvas.':
    '全員の変更が、コードにもキャンバスにも即座に全員へ反映されます。',
  'See who is there': '誰がいるかを見る',
  'The faces at the top show who has the diagram open. Their mouse pointers, cursors in the code and selections on the canvas are shown with their names.':
    '上部の顔アイコンで、誰がダイアグラムを開いているかがわかります。その人のマウスポインタ、コード内のカーソル、キャンバス上の選択が名前付きで表示されます。',
  'Freagram keeps earlier versions, so nothing is ever lost.':
    'Freagram は以前のバージョンを保管するので、何も失われません。',
  'Browse versions': 'バージョンを見る',
  'Open History to see earlier versions with who made them and when. Click one to preview it.':
    '「履歴」を開くと、以前のバージョンと作成者・日時が表示されます。クリックでプレビューできます。',
  'Restoring a version makes it current again as a new version; the newer ones stay in the history.':
    'バージョンを復元すると新しいバージョンとして現在のものになり、それより新しいものも履歴に残ります。',
  'Mark the current state as a version you can come back to.':
    '現在の状態を、あとで戻れるバージョンとして記録します。',
  'Take your diagram anywhere.': 'ダイアグラムをどこへでも持ち出せます。',
  'Pictures and documents': '画像とドキュメント',
  'Export as SVG (sharp at any size), PNG (an image for slides and chats) or PDF (for printing), from the Export menu.':
    '「書き出し」メニューから SVG（どの大きさでも鮮明）、PNG（スライドやチャット向けの画像）、PDF（印刷向け）で書き出せます。',
  'Copy the code': 'コードをコピー',
  'Copy the Mermaid code to paste it into GitHub, Notion, Markdown files and other tools that understand Mermaid.':
    'Mermaid コードをコピーして、GitHub、Notion、Markdown ファイルなど Mermaid に対応したツールに貼り付けられます。',
  'Describe what you want in plain words and let AI draw or change the diagram.':
    'やりたいことを普通の言葉で伝えると、AI がダイアグラムを描いたり変更したりします。',
  'Type a request in the assistant bar under the drawing, such as “add a step for payment”. The result goes into the code like any other edit.':
    '描画の下のアシスタントバーに「支払いのステップを追加」のような依頼を入力します。結果は他の編集と同じようにコードに入ります。',
  'Fix errors': 'エラーを修正',
  'When the code has an error, “Fix the error with AI” suggests a correction.':
    'コードにエラーがあるときは、「AI でエラーを修正」が修正案を出します。',
  'Your own key': '自分のキー',
  'The assistant uses your own AI provider API key, kept in this browser. Add it in Settings → AI assistant.':
    'アシスタントは、このブラウザに保存したあなた自身の AI プロバイダーの API キーを使います。設定 → AI アシスタントで追加してください。',
  'AI agents and the API': 'AI エージェントと API',
  'Agents and scripts can do everything you can: create, read, edit and share diagrams.':
    'エージェントやスクリプトは、ダイアグラムの作成、閲覧、編集、共有など、あなたにできることをすべて行えます。',
  'Follow the steps on the “Connect an AI agent” page to use Freagram from tools that support MCP.':
    '「AI エージェントを接続」ページの手順に従うと、MCP に対応したツールから Freagram を使えます。',
  'Create keys with only the access they need, and remove a key at any time.':
    '必要な権限だけを持つキーを作成し、いつでも削除できます。',
  'Almost everything has a shortcut, and you can change any of them to keys you like.':
    'ほとんどの操作にショートカットがあり、好きなキーに変更できます。',
  'See every shortcut': 'すべてのショートカットを見る',
  'Press ? on any page to see the list.':
    'どのページでも ? を押すと一覧が表示されます。',
  'Shapes from the keyboard': 'キーボードで形を変える',
  'With a node selected, Shift and a number gives it a shape: 1 rectangle, 2 rounded, 3 pill, 4 decision, and so on.':
    'ノードを選択中に Shift と数字を押すと形が変わります。1 は長方形、2 は角丸、3 はピル型、4 は判断、などです。',
  'Choose your own keys': '自分のキーを選ぶ',
  'In Settings → Keyboard shortcuts, press “Change” next to an action and then the keys you want. Freagram warns you when two actions share the same keys.':
    '設定 → キーボードショートカットで、操作の横の「変更」を押してから使いたいキーを押します。2 つの操作が同じキーになると警告が出ます。',
  'Jump anywhere and do anything by typing.':
    '入力するだけで、どこへでも移動し何でも実行できます。',
  'Open it': '開き方',
  'Press Ctrl/⌘ + K, type a few letters of a page or an action, and press Enter.':
    'Ctrl/⌘ + K を押し、ページ名や操作名を数文字入力して Enter を押します。',
  'Pages by number': '番号でページへ',
  'Every page has a number, like the sheets of a drawing set. Type the number in the palette to go there.':
    '各ページには図面の用紙のように番号があります。パレットに番号を入力するとそのページへ移動します。',
  'Open Settings from the menu under your picture.':
    'あなたのアイコンのメニューから設定を開きます。',
  'Profile and sign-in': 'プロフィールとサインイン',
  'Change the name others see, set a password, and link your Google or GitHub account.':
    '他の人に表示される名前の変更、パスワードの設定、Google や GitHub アカウントの連携ができます。',
  'Theme and language, kept on this device.':
    'テーマと言語。このデバイスに保存されます。',
  'Deleting your account removes your diagrams for good. This cannot be undone.':
    'アカウントを削除すると、ダイアグラムは完全に削除されます。元に戻すことはできません。',
  'User guide': 'ユーザーガイド',
  'Everything Freagram can do, and how to do it. Shortcuts shown here follow your own settings.':
    'Freagram でできることと、そのやり方をすべてまとめました。ここに表示されるショートカットはあなたの設定に従います。',
  'Search the guide': 'ガイドを検索',
  Contents: '目次',
  'Nothing in the guide matches “{query}”.':
    '「{query}」に一致する項目はガイドにありません。',
  'Choose the keys for what you do most. They are kept on this device. Press ? anywhere to see them.':
    'よく使う操作のキーを選びましょう。設定はこのデバイスに保存されます。どこでも ? を押すと一覧を見られます。',
  'Put back every shortcut': 'すべてのショートカットを元に戻す',
  'Share diagrams': 'ダイアグラムの共有',
  'Invite people to diagrams, change their role and make share links.':
    'ダイアグラムへの招待、権限の変更、共有リンクの作成。',
  'Read, change and share diagrams': 'ダイアグラムの閲覧・変更・共有',
  'Create your account': 'アカウントを作成',
  'Type the password you chose when you signed up. It shows that the sign-up was yours.':
    '登録のときに決めたパスワードを入力してください。この登録があなたのものだと確認するためです。',
  'That is not the password you chose when you signed up. Try again.':
    '登録のときに決めたパスワードと違います。もう一度お試しください。',
  'Connect an app — Freagram': 'アプリを接続 — Freagram',
  'Connected apps — Freagram': '接続済みのアプリ — Freagram',
  'Freagram has an {*} server. Any AI that speaks MCP — claude.ai, ChatGPT, Claude Code, Cursor, VS Code and many others — can list, read, create, edit, render and share your diagrams: everything you can do here, as you.':
    'Freagram には {*} サーバーがあります。MCP を話す AI なら（claude.ai、ChatGPT、Claude Code、Cursor、VS Code など）、あなたとしてダイアグラムの一覧・閲覧・作成・編集・描画・共有ができます。ここでできることすべてです。',
  'With an AI subscription: sign in, no key':
    'AI のサブスクリプションで：サインインするだけ、キーは不要',
  'Have Claude (Pro, Max or Free) or ChatGPT? Add Freagram as a connector. Your AI app does the thinking on your own subscription; Freagram stores and draws. You approve the connection on Freagram once, and no API key is needed.':
    'Claude（Pro、Max、Free）や ChatGPT を使っていますか？ Freagram をコネクタとして追加しましょう。考えるのはあなた自身のサブスクリプションの AI、Freagram は保存と描画を担当します。Freagram で一度接続を承認するだけで、API キーは要りません。',
  'Claude (claude.ai, desktop and mobile)':
    'Claude（claude.ai、デスクトップ、モバイル）',
  'In Claude, open Settings → Connectors and choose Add custom connector.':
    'Claude で「設定」→「コネクタ」を開き、「カスタムコネクタを追加」を選びます。',
  'Name it Freagram and paste the server address above. Leave the advanced OAuth settings empty.':
    '名前を Freagram にして、上のサーバーアドレスを貼り付けます。OAuth の詳細設定は空のままにします。',
  'Select Add, then Connect: Claude sends you here to approve, and back.':
    '「追加」、続いて「接続」を選ぶと、Claude がここへ承認のために案内し、また戻します。',
  'In a chat, turn Freagram on in the + menu, under Connectors.':
    'チャットの「+」メニューの「コネクタ」で Freagram をオンにします。',
  'Works on every Claude plan (the Free plan allows one custom connector). On Team and Enterprise plans an owner adds it once, in Organization settings → Connectors. A connector added on claude.ai appears in the desktop and mobile apps too.':
    'Claude のすべてのプランで使えます（Free プランはカスタムコネクタ 1 つまで）。Team と Enterprise プランでは、オーナーが「組織の設定」→「コネクタ」で一度追加します。claude.ai で追加したコネクタはデスクトップとモバイルのアプリにも表示されます。',
  'On chatgpt.com, open Settings → Apps. If your plan asks for it, turn on Developer mode under Advanced settings.':
    'chatgpt.com で「設定」→「アプリ」を開きます。プランによって必要な場合は、「詳細設定」で開発者モードをオンにします。',
  'Create an app: name it Freagram, paste the server address above, and choose OAuth as the authentication.':
    'アプリを作成します：名前を Freagram にし、上のサーバーアドレスを貼り付け、認証には OAuth を選びます。',
  'ChatGPT sends you here to approve the connection. Then pick Freagram from the tools of a chat.':
    'ChatGPT がここへ接続の承認のために案内します。あとはチャットのツールから Freagram を選びます。',
  'Which ChatGPT plans may add their own MCP apps, and where the setting is, changes from time to time: see OpenAI’s help on developer mode if the steps differ.':
    '独自の MCP アプリを追加できる ChatGPT のプランや設定の場所はときどき変わります。手順が違うときは、開発者モードについての OpenAI のヘルプをご覧ください。',
  'Then try the {*} prompt: paste any text, and your AI draws it 3–4 different ways for you to choose from. Claude Code and VS Code can connect this way too: add the server address without a key, and they open the browser to sign in.':
    'それから {*} プロンプトを試してください。好きなテキストを貼り付けると、AI がそれを 3〜4 通りに描き分け、あなたが選べます。Claude Code と VS Code もこの方法で接続できます。キーなしでサーバーアドレスを追加すると、サインインのためにブラウザーが開きます。',
  'Connected apps': '接続済みのアプリ',
  'With an API key: Claude Code, Cursor, VS Code and scripts':
    'API キーで：Claude Code、Cursor、VS Code、スクリプト',
  'Streamable HTTP. It takes an API key in the {*} header (the same key the REST API takes), or an OAuth sign-in for apps that connect that way.':
    'Streamable HTTP です。{*} ヘッダーで API キー（REST API と同じキー）を受け付けるほか、その方法で接続するアプリには OAuth のサインインも使えます。',
  Prompts: 'プロンプト',
  'Open the file from Claude Desktop’s Settings → Developer → Edit Config, and restart Claude Desktop afterwards. Simpler: add Freagram as a connector with a sign-in (above); no key or Node.js needed.':
    'Claude Desktop の「設定」→「開発者」→「構成を編集」でファイルを開き、そのあと Claude Desktop を再起動します。もっと簡単な方法：サインインでつなぐコネクタとして Freagram を追加します（上記）。キーも Node.js も不要です。',
  'Connect {app} to Freagram?': '{app} を Freagram に接続しますか？',
  '{app} will be able to work with your diagrams through Freagram’s MCP server, as you. Your AI does the thinking; Freagram only stores and draws.':
    '{app} は Freagram の MCP サーバーを通じて、あなたとしてダイアグラムを扱えるようになります。考えるのはあなたの AI、Freagram は保存と描画だけを行います。',
  'Signed in as': 'サインイン中のアカウント',
  'Your answer goes to': '回答の送り先',
  'Freagram has not checked this app: anyone can call an app anything. Only connect it if you started connecting {app} yourself, just now, and you trust {host}.':
    'Freagram はこのアプリを確認していません。アプリの名前は誰でも自由に付けられます。いまご自身で {app} の接続を始めたところで、{host} を信頼できる場合にだけ接続してください。',
  'What {app} may do': '{app} にできること',
  'You can disconnect it at any time in':
    '接続はいつでも次の場所で解除できます：',
  'Settings → Connected apps': '設定 → 接続済みのアプリ',
  'This request cannot be used': 'このリクエストは使えません',
  'Nothing was connected. Go back to the app and connect Freagram again.':
    '何も接続されていません。アプリに戻って、もう一度 Freagram を接続してください。',
  'Go to my diagrams': 'ダイアグラムへ',
  'Going back to the app': 'アプリに戻っています',
  Loading: '読み込み中',
  'Freagram does not know this app, or could not read what it says about itself.':
    'Freagram はこのアプリを知らないか、アプリが自身について公開している情報を読み取れませんでした。',
  'The app sent an incomplete or incorrect connection request.':
    'アプリから届いた接続リクエストが不完全か、正しくありません。',
  'Choose at least one thing the app may do.':
    'アプリにできることを少なくとも 1 つ選んでください。',
  'This connection request cannot be used. Start again from the app.':
    'この接続リクエストは使えません。アプリからやり直してください。',
  'AI apps you connected by signing in, such as claude.ai or ChatGPT. They work with your diagrams through the MCP server, as you, until you disconnect them.':
    'claude.ai や ChatGPT など、サインインして接続した AI アプリです。接続を解除するまで、MCP サーバーを通じてあなたとしてダイアグラムを扱います。',
  'Loading your connected apps': '接続済みのアプリを読み込み中',
  'Could not load your connected apps.':
    '接続済みのアプリを読み込めませんでした。',
  'No apps connected.': '接続済みのアプリはありません。',
  'connected {when}': '{when}に接続',
  'Disconnect {name}': '{name} の接続を解除',
  'Disconnect “{name}”?': '「{name}」の接続を解除しますか？',
  'The app loses access to your diagrams at once. To use it with Freagram again, connect it again from the app.':
    'アプリはただちにダイアグラムにアクセスできなくなります。再び Freagram で使うには、アプリからもう一度接続してください。',
  'App disconnected': 'アプリの接続を解除しました',
  'Could not disconnect the app.': 'アプリの接続を解除できませんでした。',
  'Draw a text as 3–4 different kinds of diagram, then keep the one you pick.':
    'テキストを 3〜4 種類のダイアグラムに描き、選んだものだけを残します。',
  'Mind map': 'マインドマップ',
  'Best fit': '最適な形',
  'From your text': 'テキストから',
  'Paste text or a picture, and pick from diagrams the assistant draws of it.':
    '文章や画像を貼り付けて、アシスタントが描いた図から選びます。',
  'Diagram from your text': 'テキストから図を作る',
  'Paste notes or an article, add a picture of a whiteboard or a sketch, or say what to draw, such as “an ER diagram of a library’s loans”. The assistant draws it in several ways, and you pick the one that says it best.':
    'メモや記事を貼り付けるか、ホワイトボードやスケッチの写真を加えるか、「図書館の貸出のER図」のように描きたいものを書いてください。アシスタントがいくつかの形で描くので、一番伝わるものを選んでください。',
  'Pick the drawing that says it best.': '一番伝わる図を選んでください。',
  'Your text': 'あなたのテキスト',
  'Paste or write your text here':
    'ここにテキストを貼り付けるか入力してください',
  '{count} of {max} characters': '{count} / {max} 文字',
  'Add a key in Settings': '設定でキーを追加',
  'Uses your own {provider} key. Freagram never sees your text.':
    'あなた自身の {provider} のキーを使います。Freagram があなたのテキストを見ることはありません。',
  'Draw it': '描く',
  'Use the {kind}': '{kind}を使う',
  'Change the text': 'テキストを変える',
  'Draw again': 'もう一度描く',
  'The picture to draw from': '図にする画像',
  'Remove the picture': '画像を外す',
  'Use another picture': '別の画像を使う',
  'Add a picture': '画像を追加',
  'or paste or drop one into the text box':
    'またはテキスト欄に貼り付け・ドロップ',
  'That file is not a picture.': 'このファイルは画像ではありません。',
  'That picture is too large. Use one under 25 MB.':
    '画像が大きすぎます。25 MB 未満の画像を使ってください。',
  'That picture could not be read. Try another one.':
    '画像を読み込めませんでした。別の画像を試してください。',
  'Diagram from a picture': '画像から作った図',
  'The model “{model}” cannot read pictures. In Settings, choose a model from {provider} that can.':
    'モデル「{model}」は画像を読めません。設定で、画像を読める {provider} のモデルを選んでください。',
  'Not a fit for this picture': 'この画像には合いません',
  'Not a fit for this text': 'この文章には合いません',
  'This one could not be drawn. Try drawing again.':
    'これは描けませんでした。もう一度描いてみてください。',
  'Parts of the diagram': '図のパーツ',
  Parts: 'パーツ',
  'Whole diagram': '図全体',
  '{nodes} nodes, {lines} lines to other parts':
    'ノード {nodes} 個、ほかのパーツへの線 {lines} 本',
  'Show the part': 'パーツの表示',
  'In the diagram': '図の中で',
  'On its own': '単独で',
  'This part cannot be drawn on its own.': 'このパーツは単独では描けません。',
  '{n} parts': '{n} パーツ',
  'Can comment': 'コメント可',
  '@ to mention · Ctrl/⌘ + Enter to send':
    '@ でメンション · Ctrl/⌘ + Enter で送信',
  'Comment {n}, {replies} replies': 'コメント {n}、返信 {replies} 件',
  'Comment {n}': 'コメント {n}',
  Participant: '参加者',
  Note: 'ノート',
  Comments: 'コメント',
  'Close comments': 'コメントを閉じる',
  'Which comments': '表示するコメント',
  Resolved: '解決済み',
  New: '新規',
  'Click a box, arrow or participant in the drawing to comment on it.':
    '図の中のボックス、矢印、参加者をクリックすると、そこにコメントできます。',
  'On the whole diagram': '図全体について',
  'On {what}': '{what} について',
  'New comment': '新しいコメント',
  'Write a comment': 'コメントを書く',
  Comment: 'コメントする',
  'Loading comments': 'コメントを読み込み中',
  'Could not load the comments.': 'コメントを読み込めませんでした。',
  'No resolved comments.': '解決済みのコメントはありません。',
  'No comments yet. Select a box or arrow and choose New, or comment on the whole diagram.':
    'まだコメントはありません。ボックスや矢印を選んで「新規」を押すか、図全体にコメントしてください。',
  'No comments yet.': 'まだコメントはありません。',
  'Show comment {n} on the drawing': 'コメント {n} を図の上で表示',
  'This part is no longer in the drawing.': 'この部分はもう図にありません。',
  'No longer in the drawing': '図から消えています',
  'The whole diagram': '図全体',
  'Deleted account': '削除されたアカウント',
  '(edited)': '(編集済み)',
  'Change comment': 'コメントを編集',
  'Remove the whole thread': 'スレッド全体を削除',
  'Remove comment': 'コメントを削除',
  Save: '保存',
  'Resolved by {name}': '{name} が解決済みにしました',
  Reply: '返信',
  'Open again': '再び開く',
  Resolve: '解決済みにする',
  'Remove this thread?': 'このスレッドを削除しますか？',
  'Remove this comment?': 'このコメントを削除しますか？',
  'The comment and all its replies are removed for everyone.':
    'コメントとすべての返信が、全員から見えなくなります。',
  'The comment is removed for everyone.':
    'コメントが全員から見えなくなります。',
  'That comment is no longer there.': 'そのコメントはもうありません。',
  'Resolved. It is under “Resolved” now.':
    '解決済みにしました。「解決済み」に移りました。',
  'Opened again.': '再び開きました。',
  'Could not save the comment. Try again.':
    'コメントを保存できませんでした。もう一度お試しください。',
  'Comments, {n} open': 'コメント、未解決 {n} 件',
  '{name} can now comment on this diagram':
    '{name} はこの図にコメントできるようになりました',
  'Link created. Signed-in people who have it can edit.':
    'リンクを作成しました。リンクを持っていてサインインした人は編集できます。',
  'Link created. Signed-in people who have it can comment.':
    'リンクを作成しました。リンクを持っていてサインインした人はコメントできます。',
  'Link created. Anyone who has it can view.':
    'リンクを作成しました。リンクを持っている人は誰でも閲覧できます。',
  'Comment on this diagram': 'この図にコメントする',
  'Shared for comments': 'コメント用に共有',
  'Sign in to comment': 'サインインしてコメント',
  'Read the comments on a diagram, open and resolved.':
    '図のコメントを、未解決のものも解決済みのものも読みます。',
  'Comment on a diagram or a part of it, or reply to a comment.':
    '図やその一部にコメントするか、コメントに返信します。',
  'Mark a comment thread as resolved, or open it again.':
    'コメントのスレッドを解決済みにするか、再び開きます。',
  'New entity': '新しいエンティティ',
  'Added an entity': 'エンティティを追加しました',
  'relates to': '関連する',
  'Added a relationship': 'リレーションシップを追加しました',
  'Add entity': 'エンティティを追加',
  'Add an entity': 'エンティティを追加',
  'Add a related entity': '関連するエンティティを追加',
  'Add an entity related to this one':
    'このエンティティに関連するエンティティを追加',
  'Relate to… (or drag from a handle on the entity)':
    '関連付け先…（またはエンティティのハンドルからドラッグ）',
  'At the start': '始点側',
  'At the end': '終点側',
  'Exactly one': 'ちょうど1つ',
  'Zero or one': '0または1',
  'One or more': '1つ以上',
  'Zero or more': '0以上',
  'Solid line (identifying)': '実線（識別）',
  'Dashed line (non-identifying)': '破線（非識別）',
  'Entity “{text}”': 'エンティティ「{text}」',
  'Relationship “{text}” between “{from}” and “{to}”':
    '「{from}」と「{to}」のリレーションシップ「{text}」',
  'ER diagrams have no groups to edit here.':
    'ER図には、ここで編集できるグループはありません。',
  'That cannot be done to this part of an ER diagram.':
    'ER図のこの部分にはその操作はできません。',
  'That entity is no longer in the diagram.':
    'そのエンティティはもう図にありません。',
  'An entity needs a name.': 'エンティティには名前が必要です。',
  'That relationship is no longer in the diagram.':
    'そのリレーションシップはもう図にありません。',
  'There is no such line.': 'そのような線はありません。',
  'There is no such end.': 'そのような端はありません。',
  'Added an attribute': '属性を追加しました',
  'Add attribute': '属性を追加',
  'Add an attribute to this entity': 'このエンティティに属性を追加',
  'Attribute “{text}” of “{entity}”': '「{entity}」の属性「{text}」',
  'That attribute is no longer in the diagram.':
    'その属性はもう図にありません。',
  'Write an attribute as a type and a name, such as “string email”, then any keys (PK, FK, UK) and a comment in quotes.':
    '属性は「string email」のように型と名前で書き、その後にキー（PK、FK、UK）と引用符で囲んだコメントを続けます。',
  Attribute: '属性',
  Classic: 'クラシック',
};
