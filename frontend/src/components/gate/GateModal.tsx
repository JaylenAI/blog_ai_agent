import type { GateModalState } from "../../stores/article-store";
import { FinalGate } from "./FinalGate";
import { OutlineGate } from "./OutlineGate";

export type GateProps = Omit<GateModalState, "gate"> & { onClose: () => void };

export function GateModal({ gate, ...props }: GateModalState & { onClose: () => void }) {
  return gate === "gate_one" ? <OutlineGate {...props} /> : <FinalGate {...props} />;
}
