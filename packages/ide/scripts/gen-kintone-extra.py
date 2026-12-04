# src/kintone/extra.d.ts を作る。dts-gen の kintone.d.ts に無い API を、cybozu developer network の一覧から足す
# python3 scripts/gen-kintone-extra.py
import re,json
have=set("""kintone.api kintone.api.getConcurrencyLimit kintone.api.url kintone.api.urlForGet kintone.app.getFieldElements kintone.app.getHeaderMenuSpaceElement kintone.app.getHeaderSpaceElement kintone.app.getId kintone.app.getLookupTargetAppId kintone.app.getQuery kintone.app.getQueryCondition kintone.app.getRelatedRecordsTargetAppId kintone.app.record.get kintone.app.record.getFieldElement kintone.app.record.getHeaderMenuSpaceElement kintone.app.record.getId kintone.app.record.getSpaceElement kintone.app.record.set kintone.app.record.setFieldShown kintone.app.record.setGroupFieldOpen kintone.events.off kintone.events.on kintone.getLoginUser kintone.getRequestToken kintone.getUiVersion kintone.mobile.app.getFieldElements kintone.mobile.app.getHeaderSpaceElement kintone.mobile.app.getId kintone.mobile.app.getLookupTargetAppId kintone.mobile.app.getQuery kintone.mobile.app.getQueryCondition kintone.mobile.app.getRelatedRecordsTargetAppId kintone.mobile.app.record.get kintone.mobile.app.record.getFieldElement kintone.mobile.app.record.getId kintone.mobile.app.record.getSpaceElement kintone.mobile.app.record.set kintone.mobile.app.record.setFieldShown kintone.mobile.app.record.setGroupFieldOpen kintone.mobile.portal.getContentSpaceElement kintone.mobile.space.portal.getContentSpaceElement kintone.plugin.app.getConfig kintone.plugin.app.getProxyConfig kintone.plugin.app.proxy kintone.plugin.app.proxy.upload kintone.plugin.app.setConfig kintone.plugin.app.setProxyConfig kintone.portal.getContentSpaceElement kintone.proxy kintone.proxy.upload kintone.space.portal.getContentSpaceElement""".split())
rows="""レコードのアクセス権を取得する|kintone.app.record.getPermissions|same
フィールドのアクセス権を取得する|kintone.app.record.getFieldPermissions|same
ステータスの履歴を取得する|kintone.app.record.getStatusHistory|same
利用できるアクションを取得する|kintone.app.record.getActions|same
アプリの情報を取得する|kintone.app.get|same
フォームのフィールドをまとめて取得する|kintone.app.getFormFields|same
フォームのレイアウトを取得する|kintone.app.getFormLayout|same
テスト環境かどうかを取得する|kintone.app.isTestEnvironment|same
メンテナンスモードかどうかを取得する|kintone.app.isMaintenanceMode|same
アプリの説明の表示/非表示を変更する|kintone.app.showDescription|none
アプリのアイコンの URL を取得する|kintone.app.getIcons|same
一覧の設定を取得する|kintone.app.getView|same
一覧の一覧を取得する|kintone.app.getViews|same
グラフの一覧を取得する|kintone.app.getReports|same
プロセス管理の設定を取得する|kintone.app.getStatus|same
実行できるステータスのアクションを取得する|kintone.app.record.getStatusActions|same
現在の作業者を取得する|kintone.app.record.getAssignees|same
カテゴリーを取得する|kintone.app.getCategories|same
アプリのアクセス権を取得する|kintone.app.getPermissions|same
スペースの情報を取得する|kintone.space.get|same
スペースのアクセス権を取得する|kintone.space.getPermissions|same
利用できる機能を取得する|kintone.system.getAvailableFeatures|same
システムのアクセス権を取得する|kintone.system.getPermissions|same
試用期間中かどうかを取得する|kintone.license.isTrial|same
契約プランを取得する|kintone.license.getSubscriptionPlan|same
ユーザーのカスタム項目を取得する|kintone.user.getCustomFields|same
ユーザーのグループを取得する|kintone.user.getGroups|same
ユーザーの組織を取得する|kintone.user.getOrganizations|same
画面の種類を取得する|kintone.getPageType|same
ユーザーのアイコンを取得する|kintone.user.getIcons|same
ほかのサービスを使えるかを取得する|kintone.getAvailableServices|same
ドメインの情報を取得する|kintone.getDomain|same
使える API の種類を取得する|kintone.getAvailableApiTypes|same
クライアント証明書でアクセスしているかを取得する|kintone.isAccessWithClientCertificateAuthentication|same
モバイルアプリからのアクセスかを取得する|kintone.isMobileApp|same
モバイルの画面かを取得する|kintone.isMobilePage|same
ユーザーの個人設定を取得する|kintone.getUserPreference|same
cybozu.com 共通管理者かどうかを取得する|kintone.isUsersAndSystemAdministrator|same
新しいデザインの UI かを取得する|kintone.isRevampedUI|same
確認ダイアログを表示する|kintone.showConfirmDialog|kintone.mobile.showConfirmBottomSheet
ダイアログを作る|kintone.createDialog|kintone.mobile.createBottomSheet
画面上部にメッセージを表示する|kintone.showNotification|kintone.mobile.showNotification
kintone の画面の URL を作る|kintone.buildPageUrl|same
キーボードショートカットを設定する|kintone.setKeyboardShortcuts|none
キーボードショートカットの状態を取得する|kintone.getKeyboardShortcuts|none
フィールドが表示されているかを取得する|kintone.app.record.isFieldVisible|kintone.mobile.app.record.isFieldVisible
グループフィールドが開いているかを取得する|kintone.app.record.isGroupFieldOpen|kintone.mobile.app.record.isGroupFieldOpen
フィールドのスタイルを変更する|kintone.app.record.setFieldStyle|kintone.mobile.app.record.setFieldStyle
フィールドのスタイルを取得する|kintone.app.record.getFieldStyle|kintone.mobile.app.record.getFieldStyle
一覧のスタイルを変更する|kintone.app.setRecordListStyle|kintone.mobile.app.setRecordListStyle
一覧のスタイルを取得する|kintone.app.getRecordListStyle|kintone.mobile.app.getRecordListStyle
レコード追加ボタンの表示/非表示を変更する|kintone.app.showAddRecordButton|kintone.mobile.app.showAddRecordButton
アプリの設定ボタンの表示/非表示を変更する|kintone.app.showAppSettingsButton|none
再利用ボタンの表示/非表示を変更する|kintone.app.record.showDuplicateRecordButton|none
編集ボタンの表示/非表示を変更する|kintone.app.record.showEditRecordButton|kintone.mobile.app.record.showEditRecordButton
絞り込みボタンの表示/非表示を変更する|kintone.app.showFilterButton|kintone.mobile.app.showFilterButton
一覧・グラフを選ぶパーツの表示/非表示を変更する|kintone.app.showViewAndReportSelector|none
グラフを選ぶパーツの表示/非表示を変更する|none|kintone.mobile.app.showReportSelector
グラフの選択肢の表示/非表示を変更する|kintone.app.showReportSelectorItems|kintone.mobile.app.showReportSelectorItems
一覧を選ぶパーツの表示/非表示を変更する|none|kintone.mobile.app.showViewSelector
一覧の選択肢の表示/非表示を変更する|kintone.app.showViewSelectorItems|kintone.mobile.app.showViewSelectorItems
オプションボタンの表示/非表示を変更する|kintone.app.showOptionsButton|kintone.mobile.app.showOptionsButton
レコードの前後移動の表示/非表示を変更する|kintone.app.record.showPager|kintone.mobile.app.record.showPager
グラフボタンの表示/非表示を変更する|kintone.app.showReportButton|none
サイドバーの表示/非表示を変更する|kintone.app.record.showSideBar|none
アクションボタンの表示/非表示を変更する|kintone.app.record.showActionButton|kintone.mobile.app.record.showActionButton
ステータスのアクションボタンの表示/非表示を変更する|kintone.app.record.showStatusActionButton|kintone.mobile.app.record.showStatusActionButton
作業者を変更するボタンの表示/非表示を変更する|kintone.app.record.showChangeAssigneeButton|none
テーブルの行追加ボタンの表示/非表示を変更する|kintone.app.record.showAddTableRowButtons|kintone.mobile.app.record.showAddTableRowButtons
テーブルの行削除ボタンの表示/非表示を変更する|kintone.app.record.showDeleteTableRowButtons|kintone.mobile.app.record.showDeleteTableRowButtons
アプリの説明の表示状態を取得する|kintone.app.getDescriptionDisplayState|none
サイドバーの表示状態を取得する|kintone.app.record.getSideBarDisplayState|none
レコード追加ボタンの表示状態を取得する|kintone.app.getAddRecordButtonDisplayState|kintone.mobile.app.getAddRecordButtonDisplayState
編集ボタンの表示状態を取得する|kintone.app.record.getEditRecordButtonDisplayState|kintone.mobile.app.record.getEditRecordButtonDisplayState
再利用ボタンの表示状態を取得する|kintone.app.record.getDuplicateRecordButtonDisplayState|none
アプリの設定ボタンの表示状態を取得する|kintone.app.getAppSettingsButtonDisplayState|none
オプションボタンの表示状態を取得する|kintone.app.getOptionsButtonDisplayState|kintone.mobile.app.getOptionsButtonDisplayState
レコードの前後移動の表示状態を取得する|kintone.app.record.getPagerDisplayState|kintone.mobile.app.record.getPagerDisplayState
絞り込みボタンの表示状態を取得する|kintone.app.getFilterButtonDisplayState|kintone.mobile.app.getFilterButtonDisplayState
グラフボタンの表示状態を取得する|kintone.app.getReportButtonDisplayState|none
一覧・グラフを選ぶパーツの表示状態を取得する|kintone.app.getViewAndReportSelectorDisplayState|none
グラフを選ぶパーツの表示状態を取得する|none|kintone.mobile.app.getReportSelectorDisplayState
グラフの選択肢の表示状態を取得する|kintone.app.getReportSelectorItemsDisplayState|kintone.mobile.app.getReportSelectorItemsDisplayState
一覧を選ぶパーツの表示状態を取得する|none|kintone.mobile.app.getViewSelectorDisplayState
一覧の選択肢の表示状態を取得する|kintone.app.getViewSelectorItemsDisplayState|kintone.mobile.app.getViewSelectorItemsDisplayState
アクションボタンの表示状態を取得する|kintone.app.record.getActionButtonDisplayState|kintone.mobile.app.record.getActionButtonDisplayState
ステータスのアクションボタンの表示状態を取得する|kintone.app.record.getStatusActionButtonDisplayState|kintone.mobile.app.record.getStatusActionButtonDisplayState
作業者を変更するボタンの表示状態を取得する|kintone.app.record.getChangeAssigneeButtonDisplayState|none
テーブルの行追加ボタンの表示状態を取得する|kintone.app.record.getAddTableRowButtonsDisplayState|kintone.mobile.app.record.getAddTableRowButtonsDisplayState
テーブルの行削除ボタンの表示状態を取得する|kintone.app.record.getDeleteTableRowButtonsDisplayState|kintone.mobile.app.record.getDeleteTableRowButtonsDisplayState"""
fns={}
def add(full,desc):
    if full in have: return
    ns,fn=full.rsplit('.',1); fns.setdefault(ns,[]).append((fn,desc))
for r in rows.split('\n'):
    d,pc,mb=r.split('|')
    if pc!='none': add(pc,d)
    if mb not in ('same','none'): add(mb,d+'(モバイル)')
add('kintone.showLoading','ローディングの表示/非表示を変更する'); add('kintone.mobile.showLoading','ローディングの表示/非表示を変更する(モバイル)')
SPECIAL={
 'kintone.showLoading':"(state: 'VISIBLE' | 'HIDDEN'): Promise<void>",
 'kintone.mobile.showLoading':"(state: 'VISIBLE' | 'HIDDEN'): Promise<void>",
 'kintone.showNotification':"(type: 'ERROR' | 'SUCCESS' | 'INFO', message: string): Promise<void>",
 'kintone.mobile.showNotification':"(type: 'ERROR' | 'SUCCESS' | 'INFO', message: string): Promise<void>",
 'kintone.showConfirmDialog':"(config: ConfirmDialogConfig): Promise<'OK' | 'CANCEL' | 'CLOSE'>",
 'kintone.createDialog':"(config: DialogConfig): Promise<{ show(): Promise<'OK' | 'CANCEL' | 'CLOSE' | 'FUNCTION'>; close(): void }>",
 'kintone.app.getFormFields':"(): Promise<Record<string, FormFieldProperty>>",
 'kintone.app.record.setFieldStyle':"(fieldCode: string, config: FieldStyleConfig | 'DEFAULT'): Promise<void>",
 'kintone.mobile.app.record.setFieldStyle':"(fieldCode: string, config: FieldStyleConfig | 'DEFAULT'): Promise<void>",
}
PRELUDE='''  type HexColor = string;
  type StyleValue<T> = T | 'DEFAULT';
  /** フィールドのスタイル(各プロパティに 'DEFAULT' で個別に解除) */
  interface FieldStyleConfig {
    /** フィールドのコンテンツ */
    content?: { backgroundColor?: StyleValue<HexColor>; color?: StyleValue<HexColor>; fontWeight?: StyleValue<'normal' | 'bold'>; textDecoration?: StyleValue<'none' | 'underline' | 'line-through'>; borderColor?: StyleValue<HexColor> };
    /** フィールドの背景 */
    background?: { backgroundColor?: StyleValue<HexColor> };
    /** フィールド名 */
    label?: { color?: StyleValue<HexColor>; fontWeight?: StyleValue<'normal' | 'bold'>; textDecoration?: StyleValue<'none' | 'underline' | 'line-through'> };
  }
  interface ConfirmDialogConfig {
    title?: string;
    /** \\n は改行になる */
    body?: string;
    showOkButton?: boolean;
    okButtonText?: string;
    showCancelButton?: boolean;
    cancelButtonText?: string;
    /** false なら Esc でも閉じない */
    showCloseButton?: boolean;
  }
  interface DialogConfig {
    title?: string;
    /** そのまま入るので、必要ならサニタイズする */
    body?: HTMLElement;
    showOkButton?: boolean;
    okButtonText?: string;
    showCancelButton?: boolean;
    cancelButtonText?: string;
    showCloseButton?: boolean;
    /** 閉じる前に呼ばれる。false(か false になる Promise)を返すと閉じない */
    beforeClose?: (action: 'OK' | 'CANCEL' | 'CLOSE') => boolean | void | Promise<boolean | void>;
  }
  /** REST API(フォームのフィールド)の properties と同じ形 */
  interface FormFieldProperty { type: string; code: string; label: string; [key: string]: any }
'''
out=["// kintone JavaScript API のうち、@kintone/dts-gen の kintone.d.ts にまだ無いもの(cybozu developer network の一覧から)。",
"// 引数と戻り値は API ごとに違うので any にしてある(補完と説明のため)。詳しくは https://cybozu.dev/ja/kintone/docs/js-api",
"declare namespace kintone {", PRELUDE]
def emit(ns):
    parts=ns.split('.')[1:]
    ind='  '
    lines=[]
    for i,p in enumerate(parts): lines.append(ind*(i+1)+f"namespace {p} {{")
    d=len(parts)+1
    for fn,desc in fns[ns]:
        sig=SPECIAL.get(ns+"."+fn,"(...args: any[]): any")
        lines.append(ind*d+f"/** {desc} */")
        lines.append(ind*d+f"function {fn}{sig};")
    for i in reversed(range(len(parts))): lines.append(ind*(i+1)+"}")
    return lines
for ns in sorted(fns): out+=emit(ns)
out.append("}")
open(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','src','kintone','extra.d.ts'),'w').write('\n'.join(out)+'\n')
print(sum(len(v) for v in fns.values()), sorted(fns))
