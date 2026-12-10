'use client';
import dynamic from 'next/dynamic';
import type { GraphSlotComponent } from '@gisik-nokma/app-core';

/** Client-only: the panel mounts a camera, a Worker and DOM measurement (spec §9.2). A route that opens no graph pays nothing. */
const WorkflowPanel = dynamic(() => import('./workflow-panel.js').then((m) => m.WorkflowPanel), {
  ssr: false,
  loading: () => <div className="gn-wf" aria-busy="true" />,
});

export const TicketWorkflowTab: GraphSlotComponent = (props) => <WorkflowPanel {...props} />;
