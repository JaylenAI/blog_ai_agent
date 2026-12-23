import { api } from "../../../api/client";
import { useSettingsForm } from "../../../hooks/use-settings-form";
import { useProfileStore } from "../../../stores/profile-store";
import type { ProfileSettings } from "../../../types/settings";
import { TextField } from "../../common/Field";
import { SettingsFormView } from "./SettingsFormView";

const SOURCE = {
  label: "프로필",
  load: api.settings.getProfile,
  save: api.settings.updateProfile,
  onSaved: (profile: ProfileSettings) => useProfileStore.getState().setProfile(profile),
};

export function ProfileForm() {
  const form = useSettingsForm<ProfileSettings>(SOURCE);
  return (
    <SettingsFormView form={form}>
      {(profile, change) => (
        <>
          <TextField
            label="표시 이름"
            hint="썸네일과 발행 HTML 의 글쓴이로 들어갑니다"
            value={profile.author}
            onChange={(author) => change({ author })}
            maxLength={60}
          />
          <TextField
            label="블로그 이름"
            hint="썸네일과 발행 HTML 의 블로그 이름으로 들어갑니다"
            value={profile.blog_name}
            onChange={(blog_name) => change({ blog_name })}
            maxLength={60}
          />
          <TextField
            label="블로그 주소"
            hint="연결 상태를 확인할 때 씁니다. https:// 는 빼고 적어도 됩니다"
            value={profile.blog_url}
            onChange={(blog_url) => change({ blog_url })}
            placeholder="https://myblog.tistory.com"
            maxLength={300}
          />
          <TextField
            label="아바타 이니셜"
            hint="사이드바 아래에 보입니다. 비우면 표시 이름에서 만듭니다"
            value={profile.avatar_initials}
            onChange={(avatar_initials) => change({ avatar_initials })}
            maxLength={4}
          />
        </>
      )}
    </SettingsFormView>
  );
}
