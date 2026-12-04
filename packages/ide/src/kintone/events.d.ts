// kintone.events.on のイベント名と event の型(cybozu developer network の「イベント」の一覧から)。
// event.record の型は kintone.AppRecordRegistry から取る。src/fields.ts(fields コマンドで作る)があれば、反映先アプリのレコードの型になる。
// どのイベントにも [key: string]: any を付けてあるので、ここに書いていないプロパティ(error / url など)もそのまま使える。
declare namespace kintone {
  /** src/fields.ts が `interface AppRecordRegistry { record: AppRecord }` を足す(fields コマンドで作る) */
  interface AppRecordRegistry {}
  /** 今のプロジェクトのレコードの型(src/fields.ts が無ければ、何でも入る形) */
  type CurrentRecord = AppRecordRegistry extends { record: infer R } ? R : { [fieldCode: string]: { type?: string; value: any } };
  /** 今のプロジェクトのフィールドコード */
  type FieldCode = keyof CurrentRecord & string;

  namespace events {
    /** レコード一覧画面を表示した後 */
    type IndexShowName = 'app.record.index.show' | 'mobile.app.record.index.show';
    /** 一覧のインライン編集 */
    type IndexEditName = 'app.record.index.edit.show' | 'app.record.index.edit.submit' | 'app.record.index.edit.submit.success' | 'app.record.index.edit.finish';
    /** 一覧からの削除 */
    type IndexDeleteName = 'app.record.index.delete.submit' | 'app.record.index.delete.submit.success';
    /** 詳細・印刷画面 */
    type DetailName =
      | 'app.record.detail.show' | 'mobile.app.record.detail.show'
      | 'app.record.detail.delete.submit' | 'mobile.app.record.detail.delete.submit'
      | 'app.record.detail.delete.submit.success' | 'mobile.app.record.detail.delete.submit.success'
      | 'app.record.print.show';
    /** プロセス管理のアクションを実行したとき */
    type ProcessName = 'app.record.detail.process.proceed' | 'mobile.app.record.detail.process.proceed';
    /** 追加・編集画面 */
    type CreateEditName =
      | 'app.record.create.show' | 'mobile.app.record.create.show'
      | 'app.record.create.submit' | 'mobile.app.record.create.submit'
      | 'app.record.create.submit.success' | 'mobile.app.record.create.submit.success'
      | 'app.record.edit.show' | 'mobile.app.record.edit.show'
      | 'app.record.edit.submit' | 'mobile.app.record.edit.submit'
      | 'app.record.edit.submit.success' | 'mobile.app.record.edit.submit.success';
    /** フィールドの値を変更したとき(フィールドコード付き) */
    type ChangeName =
      | `app.record.create.change.${FieldCode}` | `mobile.app.record.create.change.${FieldCode}`
      | `app.record.edit.change.${FieldCode}` | `mobile.app.record.edit.change.${FieldCode}`
      | `app.record.index.edit.change.${FieldCode}`;
    /** グラフ・ポータル・スペース */
    type OtherName = 'app.report.show' | 'mobile.app.report.show' | 'portal.show' | 'mobile.portal.show' | 'space.portal.show' | 'mobile.space.portal.show';
    type EventName = IndexShowName | IndexEditName | IndexDeleteName | DetailName | ProcessName | CreateEditName | ChangeName | OtherName;

    interface BaseEvent<E> { type: E; [key: string]: any }
    interface IndexShowEvent<E> extends BaseEvent<E> {
      appId: number; viewId: number; viewName: string; viewType: 'list' | 'calendar' | 'custom';
      records: CurrentRecord[]; offset: number; size: number; date: string | null;
    }
    interface RecordEvent<E> extends BaseEvent<E> {
      appId: number;
      /** 追加画面では無い */
      recordId?: number;
      record: CurrentRecord;
    }
    interface ChangeEvent<E> extends RecordEvent<E> {
      /** row: テーブルの中のフィールドなら、その行 */
      changes: { field: any; row: any | null };
    }
    interface ProcessEvent<E> extends RecordEvent<E> {
      action: { value: string }; status: { value: string }; nextStatus: { value: string };
    }
    type EventOf<E> =
      E extends ChangeName ? ChangeEvent<E>
        : E extends IndexShowName ? IndexShowEvent<E>
          : E extends ProcessName ? ProcessEvent<E>
            : E extends IndexEditName | IndexDeleteName | DetailName | CreateEditName ? RecordEvent<E>
              : BaseEvent<E>;

    /** イベントの処理を登録する。イベント名は補完が出る。配列で複数まとめて登録できる */
    function on<E extends EventName>(event: E | E[], handler: (event: EventOf<E>) => any): void;
    function on(event: string | string[], handler: (event: any) => any): void;
  }
}
