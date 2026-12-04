// kintone JavaScript API のうち、@kintone/dts-gen の kintone.d.ts にまだ無いもの(cybozu developer network の一覧から)。
// 引数と戻り値は API ごとに違うので any にしてある(補完と説明のため)。詳しくは https://cybozu.dev/ja/kintone/docs/js-api
declare namespace kintone {
  type HexColor = string;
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
    /** \n は改行になる */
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

  /** 画面の種類を取得する */
  function getPageType(...args: any[]): any;
  /** ほかのサービスを使えるかを取得する */
  function getAvailableServices(...args: any[]): any;
  /** ドメインの情報を取得する */
  function getDomain(...args: any[]): any;
  /** 使える API の種類を取得する */
  function getAvailableApiTypes(...args: any[]): any;
  /** クライアント証明書でアクセスしているかを取得する */
  function isAccessWithClientCertificateAuthentication(...args: any[]): any;
  /** モバイルアプリからのアクセスかを取得する */
  function isMobileApp(...args: any[]): any;
  /** モバイルの画面かを取得する */
  function isMobilePage(...args: any[]): any;
  /** ユーザーの個人設定を取得する */
  function getUserPreference(...args: any[]): any;
  /** cybozu.com 共通管理者かどうかを取得する */
  function isUsersAndSystemAdministrator(...args: any[]): any;
  /** 新しいデザインの UI かを取得する */
  function isRevampedUI(...args: any[]): any;
  /** 確認ダイアログを表示する */
  function showConfirmDialog(config: ConfirmDialogConfig): Promise<'OK' | 'CANCEL' | 'CLOSE'>;
  /** ダイアログを作る */
  function createDialog(config: DialogConfig): Promise<{ show(): Promise<'OK' | 'CANCEL' | 'CLOSE' | 'FUNCTION'>; close(): void }>;
  /** 画面上部にメッセージを表示する */
  function showNotification(type: 'ERROR' | 'SUCCESS' | 'INFO', message: string): Promise<void>;
  /** kintone の画面の URL を作る */
  function buildPageUrl(...args: any[]): any;
  /** キーボードショートカットを設定する */
  function setKeyboardShortcuts(...args: any[]): any;
  /** キーボードショートカットの状態を取得する */
  function getKeyboardShortcuts(...args: any[]): any;
  /** ローディングの表示/非表示を変更する */
  function showLoading(state: 'VISIBLE' | 'HIDDEN'): Promise<void>;
  namespace app {
    /** アプリの情報を取得する */
    function get(...args: any[]): any;
    /** フォームのフィールドをまとめて取得する */
    function getFormFields(): Promise<Record<string, FormFieldProperty>>;
    /** フォームのレイアウトを取得する */
    function getFormLayout(...args: any[]): any;
    /** テスト環境かどうかを取得する */
    function isTestEnvironment(...args: any[]): any;
    /** メンテナンスモードかどうかを取得する */
    function isMaintenanceMode(...args: any[]): any;
    /** アプリの説明の表示/非表示を変更する */
    function showDescription(...args: any[]): any;
    /** アプリのアイコンの URL を取得する */
    function getIcons(...args: any[]): any;
    /** 一覧の設定を取得する */
    function getView(...args: any[]): any;
    /** 一覧の一覧を取得する */
    function getViews(...args: any[]): any;
    /** グラフの一覧を取得する */
    function getReports(...args: any[]): any;
    /** プロセス管理の設定を取得する */
    function getStatus(...args: any[]): any;
    /** カテゴリーを取得する */
    function getCategories(...args: any[]): any;
    /** アプリのアクセス権を取得する */
    function getPermissions(...args: any[]): any;
    /** 一覧のスタイルを変更する */
    function setRecordListStyle(...args: any[]): any;
    /** 一覧のスタイルを取得する */
    function getRecordListStyle(...args: any[]): any;
    /** レコード追加ボタンの表示/非表示を変更する */
    function showAddRecordButton(...args: any[]): any;
    /** アプリの設定ボタンの表示/非表示を変更する */
    function showAppSettingsButton(...args: any[]): any;
    /** 絞り込みボタンの表示/非表示を変更する */
    function showFilterButton(...args: any[]): any;
    /** 一覧・グラフを選ぶパーツの表示/非表示を変更する */
    function showViewAndReportSelector(...args: any[]): any;
    /** グラフの選択肢の表示/非表示を変更する */
    function showReportSelectorItems(...args: any[]): any;
    /** 一覧の選択肢の表示/非表示を変更する */
    function showViewSelectorItems(...args: any[]): any;
    /** オプションボタンの表示/非表示を変更する */
    function showOptionsButton(...args: any[]): any;
    /** グラフボタンの表示/非表示を変更する */
    function showReportButton(...args: any[]): any;
    /** アプリの説明の表示状態を取得する */
    function getDescriptionDisplayState(...args: any[]): any;
    /** レコード追加ボタンの表示状態を取得する */
    function getAddRecordButtonDisplayState(...args: any[]): any;
    /** アプリの設定ボタンの表示状態を取得する */
    function getAppSettingsButtonDisplayState(...args: any[]): any;
    /** オプションボタンの表示状態を取得する */
    function getOptionsButtonDisplayState(...args: any[]): any;
    /** 絞り込みボタンの表示状態を取得する */
    function getFilterButtonDisplayState(...args: any[]): any;
    /** グラフボタンの表示状態を取得する */
    function getReportButtonDisplayState(...args: any[]): any;
    /** 一覧・グラフを選ぶパーツの表示状態を取得する */
    function getViewAndReportSelectorDisplayState(...args: any[]): any;
    /** グラフの選択肢の表示状態を取得する */
    function getReportSelectorItemsDisplayState(...args: any[]): any;
    /** 一覧の選択肢の表示状態を取得する */
    function getViewSelectorItemsDisplayState(...args: any[]): any;
  }
  namespace app {
    namespace record {
      /** レコードのアクセス権を取得する */
      function getPermissions(...args: any[]): any;
      /** フィールドのアクセス権を取得する */
      function getFieldPermissions(...args: any[]): any;
      /** ステータスの履歴を取得する */
      function getStatusHistory(...args: any[]): any;
      /** 利用できるアクションを取得する */
      function getActions(...args: any[]): any;
      /** 実行できるステータスのアクションを取得する */
      function getStatusActions(...args: any[]): any;
      /** 現在の作業者を取得する */
      function getAssignees(...args: any[]): any;
      /** フィールドが表示されているかを取得する */
      function isFieldVisible(...args: any[]): any;
      /** グループフィールドが開いているかを取得する */
      function isGroupFieldOpen(...args: any[]): any;
      /** フィールドのスタイルを変更する */
      function setFieldStyle(fieldCode: string, config: FieldStyleConfig | 'DEFAULT'): Promise<void>;
      /** フィールドのスタイルを取得する */
      function getFieldStyle(...args: any[]): any;
      /** 再利用ボタンの表示/非表示を変更する */
      function showDuplicateRecordButton(...args: any[]): any;
      /** 編集ボタンの表示/非表示を変更する */
      function showEditRecordButton(...args: any[]): any;
      /** レコードの前後移動の表示/非表示を変更する */
      function showPager(...args: any[]): any;
      /** サイドバーの表示/非表示を変更する */
      function showSideBar(...args: any[]): any;
      /** アクションボタンの表示/非表示を変更する */
      function showActionButton(...args: any[]): any;
      /** ステータスのアクションボタンの表示/非表示を変更する */
      function showStatusActionButton(...args: any[]): any;
      /** 作業者を変更するボタンの表示/非表示を変更する */
      function showChangeAssigneeButton(...args: any[]): any;
      /** テーブルの行追加ボタンの表示/非表示を変更する */
      function showAddTableRowButtons(...args: any[]): any;
      /** テーブルの行削除ボタンの表示/非表示を変更する */
      function showDeleteTableRowButtons(...args: any[]): any;
      /** サイドバーの表示状態を取得する */
      function getSideBarDisplayState(...args: any[]): any;
      /** 編集ボタンの表示状態を取得する */
      function getEditRecordButtonDisplayState(...args: any[]): any;
      /** 再利用ボタンの表示状態を取得する */
      function getDuplicateRecordButtonDisplayState(...args: any[]): any;
      /** レコードの前後移動の表示状態を取得する */
      function getPagerDisplayState(...args: any[]): any;
      /** アクションボタンの表示状態を取得する */
      function getActionButtonDisplayState(...args: any[]): any;
      /** ステータスのアクションボタンの表示状態を取得する */
      function getStatusActionButtonDisplayState(...args: any[]): any;
      /** 作業者を変更するボタンの表示状態を取得する */
      function getChangeAssigneeButtonDisplayState(...args: any[]): any;
      /** テーブルの行追加ボタンの表示状態を取得する */
      function getAddTableRowButtonsDisplayState(...args: any[]): any;
      /** テーブルの行削除ボタンの表示状態を取得する */
      function getDeleteTableRowButtonsDisplayState(...args: any[]): any;
    }
  }
  namespace license {
    /** 試用期間中かどうかを取得する */
    function isTrial(...args: any[]): any;
    /** 契約プランを取得する */
    function getSubscriptionPlan(...args: any[]): any;
  }
  namespace mobile {
    /** 確認ダイアログを表示する(モバイル) */
    function showConfirmBottomSheet(...args: any[]): any;
    /** ダイアログを作る(モバイル) */
    function createBottomSheet(...args: any[]): any;
    /** 画面上部にメッセージを表示する(モバイル) */
    function showNotification(type: 'ERROR' | 'SUCCESS' | 'INFO', message: string): Promise<void>;
    /** ローディングの表示/非表示を変更する(モバイル) */
    function showLoading(state: 'VISIBLE' | 'HIDDEN'): Promise<void>;
  }
  namespace mobile {
    namespace app {
      /** 一覧のスタイルを変更する(モバイル) */
      function setRecordListStyle(...args: any[]): any;
      /** 一覧のスタイルを取得する(モバイル) */
      function getRecordListStyle(...args: any[]): any;
      /** レコード追加ボタンの表示/非表示を変更する(モバイル) */
      function showAddRecordButton(...args: any[]): any;
      /** 絞り込みボタンの表示/非表示を変更する(モバイル) */
      function showFilterButton(...args: any[]): any;
      /** グラフを選ぶパーツの表示/非表示を変更する(モバイル) */
      function showReportSelector(...args: any[]): any;
      /** グラフの選択肢の表示/非表示を変更する(モバイル) */
      function showReportSelectorItems(...args: any[]): any;
      /** 一覧を選ぶパーツの表示/非表示を変更する(モバイル) */
      function showViewSelector(...args: any[]): any;
      /** 一覧の選択肢の表示/非表示を変更する(モバイル) */
      function showViewSelectorItems(...args: any[]): any;
      /** オプションボタンの表示/非表示を変更する(モバイル) */
      function showOptionsButton(...args: any[]): any;
      /** レコード追加ボタンの表示状態を取得する(モバイル) */
      function getAddRecordButtonDisplayState(...args: any[]): any;
      /** オプションボタンの表示状態を取得する(モバイル) */
      function getOptionsButtonDisplayState(...args: any[]): any;
      /** 絞り込みボタンの表示状態を取得する(モバイル) */
      function getFilterButtonDisplayState(...args: any[]): any;
      /** グラフを選ぶパーツの表示状態を取得する(モバイル) */
      function getReportSelectorDisplayState(...args: any[]): any;
      /** グラフの選択肢の表示状態を取得する(モバイル) */
      function getReportSelectorItemsDisplayState(...args: any[]): any;
      /** 一覧を選ぶパーツの表示状態を取得する(モバイル) */
      function getViewSelectorDisplayState(...args: any[]): any;
      /** 一覧の選択肢の表示状態を取得する(モバイル) */
      function getViewSelectorItemsDisplayState(...args: any[]): any;
    }
  }
  namespace mobile {
    namespace app {
      namespace record {
        /** フィールドが表示されているかを取得する(モバイル) */
        function isFieldVisible(...args: any[]): any;
        /** グループフィールドが開いているかを取得する(モバイル) */
        function isGroupFieldOpen(...args: any[]): any;
        /** フィールドのスタイルを変更する(モバイル) */
        function setFieldStyle(fieldCode: string, config: FieldStyleConfig | 'DEFAULT'): Promise<void>;
        /** フィールドのスタイルを取得する(モバイル) */
        function getFieldStyle(...args: any[]): any;
        /** 編集ボタンの表示/非表示を変更する(モバイル) */
        function showEditRecordButton(...args: any[]): any;
        /** レコードの前後移動の表示/非表示を変更する(モバイル) */
        function showPager(...args: any[]): any;
        /** アクションボタンの表示/非表示を変更する(モバイル) */
        function showActionButton(...args: any[]): any;
        /** ステータスのアクションボタンの表示/非表示を変更する(モバイル) */
        function showStatusActionButton(...args: any[]): any;
        /** テーブルの行追加ボタンの表示/非表示を変更する(モバイル) */
        function showAddTableRowButtons(...args: any[]): any;
        /** テーブルの行削除ボタンの表示/非表示を変更する(モバイル) */
        function showDeleteTableRowButtons(...args: any[]): any;
        /** 編集ボタンの表示状態を取得する(モバイル) */
        function getEditRecordButtonDisplayState(...args: any[]): any;
        /** レコードの前後移動の表示状態を取得する(モバイル) */
        function getPagerDisplayState(...args: any[]): any;
        /** アクションボタンの表示状態を取得する(モバイル) */
        function getActionButtonDisplayState(...args: any[]): any;
        /** ステータスのアクションボタンの表示状態を取得する(モバイル) */
        function getStatusActionButtonDisplayState(...args: any[]): any;
        /** テーブルの行追加ボタンの表示状態を取得する(モバイル) */
        function getAddTableRowButtonsDisplayState(...args: any[]): any;
        /** テーブルの行削除ボタンの表示状態を取得する(モバイル) */
        function getDeleteTableRowButtonsDisplayState(...args: any[]): any;
      }
    }
  }
  namespace space {
    /** スペースの情報を取得する */
    function get(...args: any[]): any;
    /** スペースのアクセス権を取得する */
    function getPermissions(...args: any[]): any;
  }
  namespace system {
    /** 利用できる機能を取得する */
    function getAvailableFeatures(...args: any[]): any;
    /** システムのアクセス権を取得する */
    function getPermissions(...args: any[]): any;
  }
  namespace user {
    /** ユーザーのカスタム項目を取得する */
    function getCustomFields(...args: any[]): any;
    /** ユーザーのグループを取得する */
    function getGroups(...args: any[]): any;
    /** ユーザーの組織を取得する */
    function getOrganizations(...args: any[]): any;
    /** ユーザーのアイコンを取得する */
    function getIcons(...args: any[]): any;
  }
}
