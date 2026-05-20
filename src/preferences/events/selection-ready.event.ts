export const SELECTION_READY_EVENT = 'selection.ready';

export class SelectionReadyEvent {
  constructor(public readonly sessionId: string) {}
}
