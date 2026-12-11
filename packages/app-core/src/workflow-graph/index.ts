export { diffReads, highlightIds, type ReadChange } from './flow-diff.js';
export { flowSummary, initialsOf, legendOf, sceneInputOf, type FlowSummary, type LegendItem, type SceneOptions } from './flow-model.js';
export {
  FLOW_EMPTY_COPY,
  FLOW_LIST_HEADING,
  afterClause,
  draftBanner,
  edgeTooltip,
  listRows,
  nodeLabel,
  notTakenChip,
  notTakenTooltip,
  ticketsInFlowLabel,
  type ListRow,
} from './flow-sentences.js';
export {
  AUTO_MOVES_SHOWN,
  autoMoveRows,
  formatDay,
  formatMoveTime,
  inspectorOf,
  loopBodyIds,
  stateSentence,
  type AutoMoveRow,
  type InspectorModel,
  type InspectorRef,
  type LinkRow,
} from './inspector-model.js';
export { LABEL_MAX, LABEL_PROBLEM_COPY, labelProblem, linkEventFor, type LabelProblem, type LinkEnd } from './link-events.js';
export {
  ESTIMATE_MAX,
  ESTIMATE_MIN,
  parseEstimate,
  relabelEvents,
  removeLinkEvents,
  reworkEstimateEvent,
  restoreLinkEvents,
  waitForAllEvent,
  type EstimateParse,
  type LinkRef,
} from './inspector-events.js';
export {
  addLinkProblem,
  discardStepEvent,
  EMPTY_STEP_FORM,
  newStepEvents,
  NEW_STEP_PRIORITY,
  publishOrder,
  publishRefusalText,
  siblingLabels,
  stepFormHelper,
  stepFormTitle,
  TASK_TYPE_ID,
  validateStep,
  type PublishRefusal,
  type StepForm,
  type StepProblems,
  type StepValue,
} from './step-events.js';
// planner ruling 2026-10-04: T10-Q1 — no `moreNotesHeading` / `ticketNotesOf`: the "+N notes" block opens the ticket's Notes
export {
  NOTE_ATTACHED_HEADING,
  noteInspectorOf,
  OPEN_NOTE_LABEL,
  parseShowNotes,
  SHOW_NOTES_KEY,
  SHOW_NOTES_LABEL,
  showNotesValue,
  type NoteInspector,
  type NoteTicketRef,
} from './notes-model.js';
