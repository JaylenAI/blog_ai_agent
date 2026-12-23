import { useState } from "react";
import { api } from "../../../api/client";
import { useSettingsForm } from "../../../hooks/use-settings-form";
import type { ObsidianSettings } from "../../../types/settings";
import { CheckField, TextField } from "../../common/Field";
import { SettingsFormView } from "./SettingsFormView";

const SOURCE = {
  label: "Obsidian 설정",
  load: api.settings.getObsidian,
  save: api.settings.updateObsidian,
};

function splitTags(text: string): string[] {
  return text.split(",").map((tag) => tag.trim()).filter(Boolean);
}

interface TagsFieldProps {
  tags: string[];
  onChange: (tags: string[]) => void;
}

/** 쉼표를 막 친 순간에도 글자가 사라지지 않도록 적은 그대로 들고 있는다. */
function TagsField({ tags, onChange }: TagsFieldProps) {
  const [text, setText] = useState(tags.join(", "));
  return (
    <TextField
      label="기본 태그"
      hint="쉼표로 나눠 적습니다. 카테고리와 키워드 태그는 자동으로 붙습니다"
      value={text}
      onChange={(next) => {
        setText(next);
        onChange(splitTags(next));
      }}
      placeholder="blog/published"
    />
  );
}

export function ObsidianForm() {
  const form = useSettingsForm<ObsidianSettings>(SOURCE);
  return (
    <SettingsFormView form={form}>
      {(obsidian, change) => (
        <>
          <TextField
            label="볼트 경로"
            hint="서버가 있는 컴퓨터의 절대 경로입니다"
            value={obsidian.vault_path}
            onChange={(vault_path) => change({ vault_path })}
            placeholder="/home/me/ObsidianVault"
          />
          <TagsField
            tags={obsidian.frontmatter_tags}
            onChange={(frontmatter_tags) => change({ frontmatter_tags })}
          />
          <CheckField
            label="발행 준비가 끝나면 자동 저장"
            hint="꺼 두어도 편집 화면의 Obsidian 저장 단추로 직접 저장할 수 있습니다"
            checked={obsidian.auto_save}
            onChange={(auto_save) => change({ auto_save })}
          />
        </>
      )}
    </SettingsFormView>
  );
}
