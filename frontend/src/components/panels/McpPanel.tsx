import type { CheckName } from "../../types/health";
import { HealthPanel } from "./HealthPanel";
import { HealthRow } from "./HealthRow";

const CHECKS: readonly { name: CheckName; label: string }[] = [
  { name: "claude_cli", label: "Claude CLI" },
  { name: "mermaid_cli", label: "Mermaid CLI" },
  { name: "browser", label: "Chrome" },
  { name: "database", label: "DB" },
  { name: "obsidian_vault", label: "Obsidian 폴더" },
];

export function McpPanel() {
  return (
    <HealthPanel what="시스템 상태를">
      {(checks) =>
        CHECKS.map(({ name, label }) => <HealthRow key={name} label={label} check={checks[name]} />)
      }
    </HealthPanel>
  );
}
