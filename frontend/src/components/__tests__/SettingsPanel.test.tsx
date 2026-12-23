import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { useProfileStore } from "../../stores/profile-store";
import { useToastStore } from "../../stores/toast-store";
import type { GeneralSettings, ProfileSettings } from "../../types/settings";
import { SettingsPanel } from "../panels/SettingsPanel";

vi.mock("../../api/client", () => ({
  api: {
    settings: {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      getPersona: vi.fn(),
      updatePersona: vi.fn(),
      getObsidian: vi.fn(),
      updateObsidian: vi.fn(),
      getGeneral: vi.fn(),
      updateGeneral: vi.fn(),
    },
  },
}));

const PROFILE: ProfileSettings = {
  author: "글쓴이",
  blog_name: "내 블로그",
  blog_url: "",
  avatar_initials: "",
};
const GENERAL: GeneralSettings = {
  stage_timeout: 600,
  image_generation_enabled: true,
  max_images_per_article: 4,
  max_rewrites: 2,
  log_level: "INFO",
};

const settings = vi.mocked(api.settings);
const toasts = () => useToastStore.getState().toasts.map((t) => t.message);

describe("SettingsPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useToastStore.setState({ toasts: [] });
    settings.getProfile.mockResolvedValue({ success: true, data: PROFILE });
    settings.getGeneral.mockResolvedValue({ success: true, data: GENERAL });
    settings.getObsidian.mockResolvedValue({
      success: true,
      data: { vault_path: "/vault", frontmatter_tags: ["a"], auto_save: true },
    });
  });

  it("서버가 저장한 프로필을 화면 전체에 반영한다", async () => {
    const saved = { ...PROFILE, blog_url: "https://my.tistory.com" };
    settings.updateProfile.mockResolvedValue({ success: true, data: saved });
    render(<SettingsPanel />);

    fireEvent.change(await screen.findByLabelText("블로그 주소"), {
      target: { value: "my.tistory.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => expect(useProfileStore.getState().profile).toEqual(saved));
    expect(settings.updateProfile).toHaveBeenCalledWith({ ...PROFILE, blog_url: "my.tistory.com" });
    expect(screen.getByLabelText("블로그 주소")).toHaveValue("https://my.tistory.com");
    expect(screen.getByText("저장했습니다")).toBeInTheDocument();
    expect(toasts()).toEqual([]);
  });

  it("저장하지 못하면 서버가 말한 이유를 보여 주고 고친 값은 남긴다", async () => {
    settings.updateGeneral.mockRejectedValue(
      new ApiError(422, "단계별 제한 시간: 60 이상이어야 합니다"),
    );
    render(<SettingsPanel />);
    fireEvent.click(screen.getByRole("tab", { name: "일반" }));
    const input = await screen.findByLabelText("단계별 제한 시간 (초)");
    fireEvent.change(input, { target: { value: "900" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() =>
      expect(toasts()).toEqual(["일반 설정 저장 실패: 단계별 제한 시간: 60 이상이어야 합니다"]),
    );
    expect(input).toHaveValue(900);
  });

  it("읽지 못했을 때 이유와 다시 시도 단추를 보여 준다", async () => {
    settings.getProfile.mockRejectedValueOnce(new ApiError(400, "설정 파일을 읽지 못했습니다"));
    render(<SettingsPanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent("설정 파일을 읽지 못했습니다");

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByLabelText("표시 이름")).toHaveValue("글쓴이");
  });

  it("태그를 적는 중에 쉼표가 지워지지 않는다", async () => {
    settings.updateObsidian.mockImplementation((data) =>
      Promise.resolve({ success: true, data }),
    );
    render(<SettingsPanel />);
    fireEvent.click(screen.getByRole("tab", { name: "Obsidian" }));
    const input = await screen.findByLabelText("기본 태그");
    fireEvent.change(input, { target: { value: "a, " } });
    expect(input).toHaveValue("a, ");
    fireEvent.change(input, { target: { value: "a, b" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(settings.updateObsidian).toHaveBeenCalledWith(
        expect.objectContaining({ frontmatter_tags: ["a", "b"] }),
      ),
    );
  });
});
