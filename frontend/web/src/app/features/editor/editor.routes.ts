import type { Route } from '@angular/router';
import { CollabConnector } from '../../core/collab/collab-session';
import { WebSocketCollabConnector } from '../../core/collab/websocket-collab';
import { EditorPage } from './editor.page';

/**
 * The editor, together with what only the editor needs. Loaded when a
 * diagram is opened, which keeps the collaboration libraries out of the
 * bundle every other page starts with.
 */
export const editorRoutes: Route[] = [
  {
    // The diagram id comes from the parent route (`d/:id`).
    path: '',
    component: EditorPage,
    providers: [
      // Diagrams are edited live, over a WebSocket to this site's own API.
      { provide: CollabConnector, useClass: WebSocketCollabConnector },
    ],
  },
];
