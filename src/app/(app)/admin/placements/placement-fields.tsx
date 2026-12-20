// 講師配置の入力欄（新規作成と編集で共通）
import { ui } from "@/lib/ui";

export type TeacherOption = { id: string; name: string; user_number: string };

type Props = {
  teachers: TeacherOption[];
  defaults?: {
    lesson_date?: string;
    start_time?: string;
    end_time?: string;
    lesson_name?: string;
    teacher_id?: string;
    join_url?: string;
  };
};

export function PlacementFields({ teachers, defaults = {} }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label>
        <span className={ui.label}>日付</span>
        <input type="date" name="lesson_date" required defaultValue={defaults.lesson_date} className={ui.input} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={ui.label}>開始</span>
          <input type="time" name="start_time" required defaultValue={defaults.start_time} className={ui.input} />
        </label>
        <label>
          <span className={ui.label}>終了</span>
          <input type="time" name="end_time" required defaultValue={defaults.end_time} className={ui.input} />
        </label>
      </div>
      <label>
        <span className={ui.label}>授業名</span>
        <input
          type="text"
          name="lesson_name"
          required
          maxLength={50}
          placeholder="例：中2 理科"
          defaultValue={defaults.lesson_name}
          className={ui.input}
        />
      </label>
      <label>
        <span className={ui.label}>担当講師</span>
        <select name="teacher_id" required defaultValue={defaults.teacher_id ?? ""} className={ui.input}>
          <option value="" disabled>
            選択してください
          </option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.user_number} {t.name}
            </option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-2">
        <span className={ui.label}>Zoom 参加用 URL（任意）</span>
        <input
          type="url"
          name="join_url"
          placeholder="https://"
          defaultValue={defaults.join_url}
          className={ui.input}
        />
      </label>
    </div>
  );
}
