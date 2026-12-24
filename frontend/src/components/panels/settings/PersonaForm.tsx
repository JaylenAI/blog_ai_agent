import { api } from "../../../api/client";
import { useSettingsForm } from "../../../hooks/use-settings-form";
import type { BrandPersona } from "../../../types/settings";
import { CheckField, TextField } from "../../common/Field";
import { SettingsFormView } from "./SettingsFormView";

const SOURCE = {
  label: "필자 말투",
  load: api.settings.getPersona,
  save: api.settings.updatePersona,
};

export function PersonaForm() {
  const form = useSettingsForm<BrandPersona>(SOURCE);
  return (
    <SettingsFormView form={form}>
      {(persona, change) => (
        <>
          <p className="field-hint">
            저장하면 다음 글부터 본문 작성에 반영됩니다. 스타일 가이드와 어긋나는 내용은
            스타일 가이드를 따릅니다.
          </p>
          <TextField
            label="필자 이름"
            value={persona.name}
            onChange={(name) => change({ name })}
            maxLength={60}
          />
          <TextField
            label="1인칭 표현"
            value={persona.first_person}
            onChange={(first_person) => change({ first_person })}
            maxLength={20}
          />
          <TextField
            label="말투"
            value={persona.tone}
            onChange={(tone) => change({ tone })}
            maxLength={60}
          />
          <TextField
            label="글 성격"
            value={persona.writing_style}
            onChange={(writing_style) => change({ writing_style })}
            maxLength={200}
          />
          <TextField
            label="대상 독자"
            value={persona.target_audience}
            onChange={(target_audience) => change({ target_audience })}
            maxLength={200}
          />
          <TextField
            label="용어 수준"
            value={persona.vocabulary_level}
            onChange={(vocabulary_level) => change({ vocabulary_level })}
            maxLength={60}
          />
          <CheckField
            label="본문에 이모지 사용"
            checked={persona.emoji_usage}
            onChange={(emoji_usage) => change({ emoji_usage })}
          />
        </>
      )}
    </SettingsFormView>
  );
}
