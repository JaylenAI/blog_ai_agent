export type CheckStatus = "ok" | "warning" | "error" | "disabled";

export interface HealthCheck {
  status: CheckStatus;
  message: string;
  /** 무엇을 확인했는지. 실행 파일이나 폴더의 경로, 블로그 주소. */
  target: string;
  version: string;
}

export type CheckName =
  | "database"
  | "claude_cli"
  | "mermaid_cli"
  | "browser"
  | "obsidian_vault"
  | "tistory";

export interface HealthReport {
  status: "healthy" | "degraded";
  timestamp: string;
  version: string;
  checks: Record<CheckName, HealthCheck>;
}
