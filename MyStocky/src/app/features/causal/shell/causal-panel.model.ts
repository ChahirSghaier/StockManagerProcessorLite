export type CausalPanelType =
  | 'timeline'
  | 'diff'
  | 'trace'
  | 'explain'
  | 'effect';

export interface CausalPanel {
  id: string;
  type: CausalPanelType;
  title: string;
  pinned?: boolean;
}
