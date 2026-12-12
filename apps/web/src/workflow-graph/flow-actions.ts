import type { DecideActions } from './decide-actions.js';
import type { InspectorActions } from './inspector-actions.js';
import type { StepActions } from './step-actions.js';

/** Every write the Workflow view can make: one object, built by `useFlowActions`. Each task that adds writes widens this line. */
export type FlowActions = InspectorActions & StepActions & DecideActions;
