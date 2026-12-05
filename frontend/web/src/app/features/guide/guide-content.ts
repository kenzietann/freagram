import {
  BookOpen,
  Bot,
  Command,
  Download,
  History,
  Keyboard,
  LayoutDashboard,
  MousePointerClick,
  Palette,
  PanelsTopLeft,
  ScanSearch,
  Settings,
  Sparkles,
  Users,
} from 'lucide';
import { msg } from '../../core/i18n/i18n.service';

type LucideIcon = typeof BookOpen;

/** One thing Freagram does, and how to do it. */
export interface GuideItem {
  title: string;
  text: string;
  /** A shortcut (by id) that does it: its current keys are shown. */
  shortcut?: string;
  /** Keys that always do it. */
  keys?: string;
  /** Where in the app it is, when that is a page. */
  link?: { label: string; url: string };
}

export interface GuideSection {
  id: string;
  icon: LucideIcon;
  title: string;
  lead: string;
  items: GuideItem[];
}

/**
 * The user guide. Every text is English and translated where it is shown,
 * like the rest of the interface.
 */
export const GUIDE: readonly GuideSection[] = [
  {
    id: 'start',
    icon: BookOpen,
    title: msg('Getting started'),
    lead: msg(
      'Freagram turns text into diagrams. You write Mermaid code (or draw on the canvas), and the picture updates as you go.',
    ),
    items: [
      {
        title: msg('Create a diagram'),
        text: msg(
          'Press “New diagram” on the diagrams page and pick a starting point: a template for any kind of Mermaid diagram, a small starter flowchart, or an empty diagram.',
        ),
        shortcut: 'newDiagram',
      },
      {
        title: msg('Templates in your language'),
        text: msg(
          'Templates and starter diagrams are written in the language you chose for Freagram, so the labels on a new diagram are ready to read.',
        ),
      },
      {
        title: msg('Everything is saved for you'),
        text: msg(
          'Changes are saved automatically a moment after you stop typing. The status next to the title tells you when everything is saved.',
        ),
      },
      {
        title: msg('Choose your language'),
        text: msg(
          'Freagram is available in English, Japanese, Chinese, Korean and Spanish. Change it in Settings → Appearance.',
        ),
        link: {
          label: msg('Appearance settings'),
          url: '/settings/appearance',
        },
      },
    ],
  },
  {
    id: 'dashboard',
    icon: LayoutDashboard,
    title: msg('Your diagrams'),
    lead: msg('The diagrams page keeps your work organised and easy to find.'),
    items: [
      {
        title: msg('Previews'),
        text: msg(
          'Each card shows a small picture of the diagram, so you can recognise it at a glance. A diagram that cannot be drawn shows its first lines of code instead.',
        ),
      },
      {
        title: msg('Folders'),
        text: msg(
          'Create folders in the sidebar, then drag a diagram onto a folder, or use “Move to…” in its menu. Folders can hold other folders.',
        ),
      },
      {
        title: msg('Favourites'),
        text: msg(
          'Click the star on a diagram to keep it in Favourites, one click away in the sidebar.',
        ),
      },
      {
        title: msg('Search, sort and view'),
        text: msg(
          'Search by title or by text in the code, sort by last edited, newest, oldest or title, and switch between a grid and a list.',
        ),
      },
      {
        title: msg('Trash'),
        text: msg(
          'A diagram you delete goes to the Trash for 30 days. Restore it from there, or delete it for good.',
        ),
      },
      {
        title: msg('Shared with me'),
        text: msg(
          'Diagrams other people shared with you are listed under “Shared with me”. Make a copy of your own if you want to change one freely.',
        ),
      },
    ],
  },
  {
    id: 'editor',
    icon: PanelsTopLeft,
    title: msg('The editor'),
    lead: msg(
      'The code is on the left and the drawing on the right. Both always show the same diagram.',
    ),
    items: [
      {
        title: msg('Write Mermaid code'),
        text: msg(
          'Type in the code panel and the drawing follows. Suggestions appear as you type; press Enter to take one.',
        ),
      },
      {
        title: msg('Fix mistakes quickly'),
        text: msg(
          'When the code has an error, a message under the code says what is wrong. Click the line number to jump to it.',
        ),
      },
      {
        title: msg('Make room'),
        text: msg(
          'Drag the border between code and drawing to resize them, or hide the code to give the drawing the whole window.',
        ),
        shortcut: 'toggleCode',
      },
      {
        title: msg('Rename'),
        text: msg('Click the title at the top of the editor to change it.'),
      },
      {
        title: msg('Clear all'),
        text: msg(
          'Removes every node, line and label at once, keeping only the diagram type. You are asked first, and Undo brings everything back.',
        ),
        shortcut: 'clearAll',
      },
      {
        title: msg('Undo and redo'),
        text: msg(
          'Undo works for everything, whether you typed it or changed it on the canvas.',
        ),
        keys: 'Mod+KeyZ',
      },
    ],
  },
  {
    id: 'visual',
    icon: MousePointerClick,
    title: msg('Editing on the canvas'),
    lead: msg(
      'Flowcharts, sequence diagrams and ER diagrams can also be edited directly on the drawing, with the toolbar above it. Every change is written into the code for you.',
    ),
    items: [
      {
        title: msg('Select'),
        text: msg(
          'Click a node, line or group to select it. Hold Shift to select more than one, or use the Select menu in the toolbar.',
        ),
        shortcut: 'selectAll',
      },
      {
        title: msg('Add nodes'),
        text: msg(
          'Press “Add node” to place a new node. With a node selected, “Add a connected node” adds one already linked to it.',
        ),
        shortcut: 'add',
      },
      {
        title: msg('Edit text'),
        text: msg(
          'Double-click something, or select it and press Enter, to change its text. Enter saves it, Escape cancels.',
        ),
        shortcut: 'editText',
      },
      {
        title: msg('Shapes and line styles'),
        text: msg(
          'Open the shape menu to see each shape drawn next to its name: rectangle, decision, database and more. For lines, choose arrows, dotted or thick lines.',
        ),
        shortcut: 'shapeMenu',
      },
      {
        title: msg('Connect'),
        text: msg(
          'Drag from one of the small handles on the edge of a node to another node, or choose “Connect to…” from the toolbar.',
        ),
        shortcut: 'connect',
      },
      {
        title: msg('Move things around'),
        text: msg(
          'Drag nodes, lines and groups to where you want them; lines stay attached. Shift and an arrow key moves the selection a little. “Put back in place” returns it to where Mermaid drew it.',
        ),
        keys: 'Shift+Arrows',
      },
      {
        title: msg('Groups'),
        text: msg(
          'Select nodes and press “Group” to put them in a box with a title. “Ungroup” takes the box away and keeps what was inside.',
        ),
        shortcut: 'group',
      },
      {
        title: msg('Delete'),
        text: msg('Select what you want to remove and press Delete.'),
        shortcut: 'delete',
      },
    ],
  },
  {
    id: 'view',
    icon: ScanSearch,
    title: msg('Moving around the drawing'),
    lead: msg('Big diagrams are easy to explore.'),
    items: [
      {
        title: msg('Zoom'),
        text: msg(
          'Scroll the mouse wheel over the drawing, pinch on a trackpad, or use the buttons in the corner of the canvas.',
        ),
        shortcut: 'zoomIn',
      },
      {
        title: msg('Pan'),
        text: msg('Drag an empty part of the canvas, or use the arrow keys.'),
        keys: 'Arrows',
      },
      {
        title: msg('Fit and actual size'),
        text: msg(
          'Fit shows the whole diagram in the window; 1:1 shows it at its real size.',
        ),
        shortcut: 'fit',
      },
      {
        title: msg('Full screen'),
        text: msg('Show only the drawing, using the whole screen.'),
        shortcut: 'fullscreen',
      },
    ],
  },
  {
    id: 'appearance',
    icon: Palette,
    title: msg('Look and layout'),
    lead: msg('Change how a diagram looks without touching its content.'),
    items: [
      {
        title: msg('Diagram theme'),
        text: msg(
          'Pick a theme from the palette button above the drawing. The theme is saved with the diagram and used in exports.',
        ),
      },
      {
        title: msg('Layout engine'),
        text: msg(
          'For flowcharts, class, state and similar diagrams, choose between Dagre and ELK to arrange the drawing in different ways.',
        ),
      },
      {
        title: msg('Flow direction'),
        text: msg(
          'Flowcharts can run top to bottom, bottom to top, left to right or right to left.',
        ),
      },
      {
        title: msg('Light and dark'),
        text: msg(
          'Switch the whole app between light and dark with the sun and moon button, or follow your device in Settings.',
        ),
      },
    ],
  },
  {
    id: 'together',
    icon: Users,
    title: msg('Working together'),
    lead: msg(
      'Share a diagram and edit it at the same time as others, like a shared document.',
    ),
    items: [
      {
        title: msg('Share'),
        text: msg(
          'Press Share to invite people by email, and decide whether each person can edit or only view. You can also create a link that anyone can open.',
        ),
      },
      {
        title: msg('Live editing'),
        text: msg(
          'Everyone’s changes appear for everyone at once, in the code and on the canvas.',
        ),
      },
      {
        title: msg('See who is there'),
        text: msg(
          'The faces at the top show who has the diagram open. Their mouse pointers, cursors in the code and selections on the canvas are shown with their names.',
        ),
      },
    ],
  },
  {
    id: 'history',
    icon: History,
    title: msg('Version history'),
    lead: msg('Freagram keeps earlier versions, so nothing is ever lost.'),
    items: [
      {
        title: msg('Browse versions'),
        text: msg(
          'Open History to see earlier versions with who made them and when. Click one to preview it.',
        ),
        shortcut: 'history',
      },
      {
        title: msg('Restore'),
        text: msg(
          'Restoring a version makes it current again as a new version; the newer ones stay in the history.',
        ),
      },
      {
        title: msg('Save a version now'),
        text: msg('Mark the current state as a version you can come back to.'),
        shortcut: 'save',
      },
    ],
  },
  {
    id: 'export',
    icon: Download,
    title: msg('Export'),
    lead: msg('Take your diagram anywhere.'),
    items: [
      {
        title: msg('Pictures and documents'),
        text: msg(
          'Export as SVG (sharp at any size), PNG (an image for slides and chats) or PDF (for printing), from the Export menu.',
        ),
      },
      {
        title: msg('Copy the code'),
        text: msg(
          'Copy the Mermaid code to paste it into GitHub, Notion, Markdown files and other tools that understand Mermaid.',
        ),
      },
    ],
  },
  {
    id: 'assistant',
    icon: Sparkles,
    title: msg('AI assistant'),
    lead: msg(
      'Describe what you want in plain words and let AI draw or change the diagram.',
    ),
    items: [
      {
        title: msg('Describe a diagram or a change'),
        text: msg(
          'Type a request in the assistant bar under the drawing, such as “add a step for payment”. The result goes into the code like any other edit.',
        ),
      },
      {
        title: msg('Fix errors'),
        text: msg(
          'When the code has an error, “Fix the error with AI” suggests a correction.',
        ),
      },
      {
        title: msg('Your own key'),
        text: msg(
          'The assistant uses your own AI provider API key, kept in this browser. Add it in Settings → AI assistant.',
        ),
        link: { label: msg('AI assistant settings'), url: '/settings/ai' },
      },
    ],
  },
  {
    id: 'agents',
    icon: Bot,
    title: msg('AI agents and the API'),
    lead: msg(
      'Agents and scripts can do everything you can: create, read, edit and share diagrams.',
    ),
    items: [
      {
        title: msg('Connect an AI agent'),
        text: msg(
          'Follow the steps on the “Connect an AI agent” page to use Freagram from tools that support MCP.',
        ),
        link: { label: msg('Connect an AI agent'), url: '/connect' },
      },
      {
        title: msg('API keys'),
        text: msg(
          'Create keys with only the access they need, and remove a key at any time.',
        ),
        link: { label: msg('API keys'), url: '/settings/api-keys' },
      },
    ],
  },
  {
    id: 'keyboard',
    icon: Keyboard,
    title: msg('Keyboard shortcuts'),
    lead: msg(
      'Almost everything has a shortcut, and you can change any of them to keys you like.',
    ),
    items: [
      {
        title: msg('See every shortcut'),
        text: msg('Press ? on any page to see the list.'),
        shortcut: 'help',
      },
      {
        title: msg('Shapes from the keyboard'),
        text: msg(
          'With a node selected, Shift and a number gives it a shape: 1 rectangle, 2 rounded, 3 pill, 4 decision, and so on.',
        ),
        shortcut: 'shape.diamond',
      },
      {
        title: msg('Choose your own keys'),
        text: msg(
          'In Settings → Keyboard shortcuts, press “Change” next to an action and then the keys you want. Freagram warns you when two actions share the same keys.',
        ),
        link: {
          label: msg('Keyboard shortcut settings'),
          url: '/settings/shortcuts',
        },
      },
    ],
  },
  {
    id: 'palette',
    icon: Command,
    title: msg('Command palette'),
    lead: msg('Jump anywhere and do anything by typing.'),
    items: [
      {
        title: msg('Open it'),
        text: msg(
          'Press Ctrl/⌘ + K, type a few letters of a page or an action, and press Enter.',
        ),
        keys: 'Mod+KeyK',
      },
      {
        title: msg('Pages by number'),
        text: msg(
          'Every page has a number, like the sheets of a drawing set. Type the number in the palette to go there.',
        ),
      },
    ],
  },
  {
    id: 'settings',
    icon: Settings,
    title: msg('Settings'),
    lead: msg('Open Settings from the menu under your picture.'),
    items: [
      {
        title: msg('Profile and sign-in'),
        text: msg(
          'Change the name others see, set a password, and link your Google or GitHub account.',
        ),
        link: { label: msg('Profile'), url: '/settings/profile' },
      },
      {
        title: msg('Appearance'),
        text: msg('Theme and language, kept on this device.'),
        link: {
          label: msg('Appearance settings'),
          url: '/settings/appearance',
        },
      },
      {
        title: msg('Delete account'),
        text: msg(
          'Deleting your account removes your diagrams for good. This cannot be undone.',
        ),
      },
    ],
  },
];
