import { api } from "../../../api/client";
import { useSettingsForm } from "../../../hooks/use-settings-form";
import { LOG_LEVELS, type GeneralSettings } from "../../../types/settings";
import { CheckField, NumberField, SelectField } from "../../common/Field";
import { SettingsFormView } from "./SettingsFormView";

const SOURCE = {
  label: "일반 설정",
  load: api.settings.getGeneral,
  save: api.settings.updateGeneral,
};

const LOG_LEVEL_OPTIONS = LOG_LEVELS.map((level) => ({ value: level, label: level }));

export function GeneralForm() {
  const form = useSettingsForm<GeneralSettings>(SOURCE);
  return (
    <SettingsFormView form={form}>
      {(general, change) => (
        <>
          <NumberField
            label="단계별 제한 시간 (초)"
            hint="이 시간 동안 진행이 없으면 멈춥니다. 모든 단계가 이 값에 비례해 늘고 줄어듭니다"
            value={general.stage_timeout}
            onChange={(stage_timeout) => change({ stage_timeout })}
            min={60}
            max={7200}
          />
          <CheckField
            label="그림 자동 생성"
            hint="다음에 시작하는 글부터 적용됩니다"
            checked={general.image_generation_enabled}
            onChange={(image_generation_enabled) => change({ image_generation_enabled })}
          />
          <NumberField
            label="글당 최대 그림 수"
            value={general.max_images_per_article}
            onChange={(max_images_per_article) => change({ max_images_per_article })}
            min={0}
            max={10}
          />
          <NumberField
            label="자동 고쳐 쓰기 횟수"
            hint="검증 통과율이 기준에 못 미치면 걸린 섹션만 고쳐 쓰고 다시 검증합니다. 0이면 끕니다"
            value={general.max_rewrites}
            onChange={(max_rewrites) => change({ max_rewrites })}
            min={0}
            max={2}
          />
          <SelectField
            label="서버 로그 수준"
            hint="저장하면 바로 적용됩니다"
            value={general.log_level}
            options={LOG_LEVEL_OPTIONS}
            onChange={(log_level) => change({ log_level })}
          />
        </>
      )}
    </SettingsFormView>
  );
}
