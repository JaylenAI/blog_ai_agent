import { create } from "zustand";
import { api } from "../api/client";
import type { ProfileSettings } from "../types/settings";

const EMPTY_PROFILE: ProfileSettings = {
  author: "",
  blog_name: "",
  blog_url: "",
  avatar_initials: "",
};

interface ProfileState {
  /** 서버에 저장된 글쓴이와 블로그 정보. 읽기 전에는 빈 값이다. */
  profile: ProfileSettings;
  setProfile: (profile: ProfileSettings) => void;
  load: () => Promise<void>;
}

export const useProfileStore = create<ProfileState>((set) => ({
  profile: EMPTY_PROFILE,
  setProfile: (profile) => set({ profile }),
  load: async () => {
    const res = await api.settings.getProfile();
    if (res.success && res.data) set({ profile: res.data });
  },
}));

const MAX_INITIALS = 2;

/** 이니셜을 정하지 않았으면 이름에서 만든다. "Kim Minsu" → "KM", "김민수" → "김민" */
export function initialsOf({ avatar_initials, author }: ProfileSettings): string {
  if (avatar_initials) return avatar_initials;
  const words = author.trim().split(/\s+/);
  const letters = words.length > 1 ? words.map((word) => word[0] ?? "") : [...(words[0] ?? "")];
  return letters.slice(0, MAX_INITIALS).join("").toUpperCase();
}
