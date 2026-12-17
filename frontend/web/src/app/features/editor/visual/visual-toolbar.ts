import {
  CdkMenu,
  CdkMenuItem,
  CdkMenuItemRadio,
  CdkMenuTrigger,
} from '@angular/cdk/menu';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import type {
  ElementRef as DiagramRef,
  VariantGroup,
} from '@freagram/diagram-edit';
import {
  Cable,
  ChevronDown,
  Group,
  Info,
  ListPlus,
  MousePointer2,
  Pencil,
  RotateCcw,
  Plus,
  Shapes,
  SquarePlus,
  Trash2,
  Ungroup,
} from 'lucide';
import { Icon } from '../../../core/ui/icon';
import { ShapeIcon } from '../../../core/ui/shape-icon';
import { Keys } from '../../../core/shortcuts/keys';
import { Shortcuts } from '../../../core/shortcuts/shortcuts';
import { DiagramCanvas } from '../diagram-canvas';
import { VisualEditor } from './visual-editor';
import { I18n, msg } from '../../../core/i18n/i18n.service';

/**
 * The tools of the visual editor, in one fixed place above the diagram:
 * what can be added, and what can be done to what is selected. Everything
 * the pointer can do on the canvas itself (select, connect by dragging,
 * double-click to rename) can also be done from here, with the keyboard.
 */
@Component({
  selector: 'fg-visual-toolbar',
  imports: [
    Icon,
    ShapeIcon,
    Keys,
    CdkMenu,
    CdkMenuItem,
    CdkMenuItemRadio,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = visual.state();
    @if (state === 'unreadable') {
      <p class="note" role="status">
        <fg-icon [icon]="icons.info" [size]="16" />
        {{ t('This diagram uses syntax that can only be edited as code.') }}
      </p>
    } @else if (state === 'ready' || state === 'busy') {
      <!-- One and the same bar while the drawing catches up with the code:
           a tool that has the focus keeps it. -->
      @let document = visual.document();
      @let one = visual.selected();
      @let many = visual.selection();
      @let idle = !visual.usable();
      <div class="bar" role="toolbar" [attr.aria-label]="t('Edit the diagram')">
        <button
          type="button"
          class="tool"
          [disabled]="idle"
          [attr.aria-label]="t(addText())"
          [title]="t(addTitle()) + shortcuts.hint('add')"
          (click)="add()"
        >
          <fg-icon [icon]="icons.add" />
          <span class="tool__label">{{ t(addText()) }}</span>
        </button>

        <button
          type="button"
          class="tool"
          [attr.aria-label]="t('Select')"
          [title]="t('Select something in the diagram')"
          [disabled]="!document?.elements?.length"
          [cdkMenuTriggerFor]="selectMenu"
        >
          <fg-icon [icon]="icons.select" />
          <fg-icon [icon]="icons.chevron" [size]="12" />
        </button>

        @if (many.length > 0) {
          <span class="divider" aria-hidden="true"></span>
          <span class="what" [title]="summary()">{{ summary() }}</span>
        }

        @if (one) {
          @if (one.canEditText) {
            <button
              type="button"
              class="tool"
              [attr.aria-label]="t('Edit text')"
              [title]="t('Edit text (Enter, or double-click)')"
              [disabled]="idle"
              (click)="visual.editText()"
            >
              <fg-icon [icon]="icons.text" />
            </button>
          }
          @if (one.variants.length > 0) {
            <button
              type="button"
              class="tool"
              [attr.aria-label]="t(variantText())"
              [title]="t(variantText()) + shortcuts.hint('shapeMenu')"
              [disabled]="idle"
              [cdkMenuTriggerFor]="variantMenu"
              #variantTrigger="cdkMenuTriggerFor"
            >
              @if (one.variant) {
                <fg-shape-icon [variant]="one.variant" />
              } @else {
                <fg-icon [icon]="icons.shape" />
              }
              <fg-icon [icon]="icons.chevron" [size]="12" />
            </button>
          }
          @for (group of one.variantGroups ?? []; track group.id) {
            <button
              type="button"
              class="tool"
              [attr.aria-label]="t(group.label)"
              [title]="t(group.label) + ': ' + t(valueLabel(group))"
              [disabled]="idle"
              [cdkMenuTriggerFor]="groupMenu"
              [cdkMenuTriggerData]="{ $implicit: group }"
            >
              @if (group.value) {
                <fg-shape-icon
                  [variant]="group.value"
                  [mirrored]="group.id === 'from'"
                />
              }
              <fg-icon [icon]="icons.chevron" [size]="12" />
            </button>
          }
          @if (one.canConnect) {
            @if (one.ref.type === 'node') {
              <button
                type="button"
                class="tool"
                [attr.aria-label]="t(addConnectedText())"
                [title]="
                  t(addConnectedTitle()) + shortcuts.hint('addConnected')
                "
                [disabled]="idle"
                (click)="add(true)"
              >
                <fg-icon [icon]="icons.addConnected" />
              </button>
            }
            <button
              type="button"
              class="tool"
              [attr.aria-label]="t('Connect to')"
              [title]="t(connectText()) + shortcuts.hint('connect')"
              [disabled]="idle"
              [cdkMenuTriggerFor]="connectMenu"
              #connectTrigger="cdkMenuTriggerFor"
            >
              <fg-icon [icon]="icons.connect" />
              <fg-icon [icon]="icons.chevron" [size]="12" />
            </button>
          }
          @if (one.canAddMember) {
            <button
              type="button"
              class="tool"
              [attr.aria-label]="t('Add attribute')"
              [title]="t('Add an attribute to this entity')"
              [disabled]="idle"
              (click)="addMember()"
            >
              <fg-icon [icon]="icons.addMember" />
            </button>
          }
          @if (one.canUngroup) {
            <button
              type="button"
              class="tool"
              [attr.aria-label]="t('Ungroup')"
              [title]="
                t('Ungroup: keep what is inside') + shortcuts.hint('ungroup')
              "
              [disabled]="idle"
              (click)="ungroup()"
            >
              <fg-icon [icon]="icons.ungroup" />
            </button>
          }
        }

        @if (canGroup()) {
          <button
            type="button"
            class="tool"
            [attr.aria-label]="t('Group')"
            [title]="t('Put into a group') + shortcuts.hint('group')"
            [disabled]="idle"
            (click)="group()"
          >
            <fg-icon [icon]="icons.group" />
          </button>
        }

        @if (visual.canResetPlace()) {
          <button
            type="button"
            class="tool"
            [attr.aria-label]="t('Put back in place')"
            [title]="
              t('Put back where it was drawn') + shortcuts.hint('resetPlace')
            "
            [disabled]="idle"
            (click)="visual.resetPlace()"
          >
            <fg-icon [icon]="icons.reset" />
          </button>
        }

        @if (many.length > 0) {
          <button
            type="button"
            class="tool tool--danger"
            [attr.aria-label]="t('Delete')"
            [title]="t('Delete') + shortcuts.hint('delete')"
            [disabled]="idle"
            (click)="remove()"
          >
            <fg-icon [icon]="icons.delete" />
          </button>
        }
      </div>
    }

    <span class="fg-visually-hidden" role="status" aria-live="polite">{{
      visual.announcement()
    }}</span>

    <ng-template #selectMenu>
      <div class="fg-menu list" cdkMenu>
        @for (
          element of visual.document()?.elements ?? [];
          track element.ref.type + element.ref.id
        ) {
          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItem
            (cdkMenuItemTriggered)="visual.select([element.ref])"
          >
            {{ visual.nameOf(element) }}
          </button>
        }
      </div>
    </ng-template>

    <ng-template #variantMenu>
      <div class="fg-menu list" cdkMenu>
        @for (variant of visual.selected()?.variants ?? []; track variant.id) {
          @let keys = shortcuts.keys('shape.' + variant.id);
          <button
            type="button"
            class="fg-menu__item variant"
            cdkMenuItemRadio
            [cdkMenuItemChecked]="visual.selected()?.variant === variant.id"
            (cdkMenuItemTriggered)="setVariant(variant.id)"
          >
            <fg-shape-icon [variant]="variant.id" />
            <span class="variant__label">{{ t(variant.label) }}</span>
            @if (keys && visual.selected()?.ref?.type === 'node') {
              <fg-keys class="is-small" [combo]="keys" />
            }
          </button>
        }
      </div>
    </ng-template>

    <ng-template #groupMenu let-group>
      <div class="fg-menu list" cdkMenu [attr.aria-label]="t(group.label)">
        @for (option of group.options; track option.id) {
          <button
            type="button"
            class="fg-menu__item variant"
            cdkMenuItemRadio
            [cdkMenuItemChecked]="group.value === option.id"
            (cdkMenuItemTriggered)="setVariant(option.id, group.id)"
          >
            <fg-shape-icon
              [variant]="option.id"
              [mirrored]="group.id === 'from'"
            />
            <span class="variant__label">{{ t(option.label) }}</span>
          </button>
        }
      </div>
    </ng-template>

    <ng-template #connectMenu>
      <div class="fg-menu list" cdkMenu>
        @for (element of targets(); track element.ref.type + element.ref.id) {
          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItem
            (cdkMenuItemTriggered)="connectTo(element.ref)"
          >
            {{ visual.nameOf(element) }}
          </button>
        }
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      // In the middle, and as wide as the canvas if it has to be. (Placed
      // with "left: 50%" it would be squeezed at half that width.)
      position: absolute;
      top: var(--fg-space-3);
      right: var(--fg-space-3);
      left: var(--fg-space-3);
      z-index: 1;
      width: fit-content;
      margin-inline: auto;
    }

    // (On a narrow canvas the bar is as wide as there is room, and what
    // does not fit is reached by scrolling it sideways.)
    .bar {
      max-width: 100%;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .bar,
    .note {
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 3px;
      border: 1px solid var(--_panel-border, var(--fg-border));
      border-radius: var(--fg-radius-lg);
      background: var(--_panel, var(--fg-surface));
      color: var(--_ink, var(--fg-text));
      box-shadow: var(--fg-shadow-raised);
    }

    .note {
      gap: var(--fg-space-2);
      margin: 0;
      padding: var(--fg-space-2) var(--fg-space-3);
      color: var(--_ink-muted, var(--fg-text-muted));
      font-size: var(--fg-text-sm);
    }

    .tool {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--fg-space-1);
      min-width: calc(var(--fg-control-height) - 4px);
      height: calc(var(--fg-control-height) - 4px);
      padding: 0 var(--fg-space-2);
      border-radius: var(--fg-radius-md);
      color: inherit;
      font-size: var(--fg-text-sm);
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      transition: background-color var(--fg-duration-fast) var(--fg-ease);

      &:hover:not(:disabled),
      &[aria-expanded='true'] {
        background: var(--_panel-hover, var(--fg-surface-2));
      }

      &:focus-visible {
        outline: 2px solid var(--_accent, var(--fg-focus-ring));
        outline-offset: 1px;
      }

      &:disabled {
        opacity: 0.45;
        cursor: default;
      }

      &--danger:hover:not(:disabled) {
        color: var(--fg-danger);
      }
    }

    .divider {
      flex: none;
      width: 1px;
      height: 1.25rem;
      margin: 0 var(--fg-space-1);
      background: var(--_panel-border, var(--fg-border));
    }

    .what {
      // The one thing in the bar that gives way when there is little room.
      flex: 0 1 auto;
      min-width: 0;
      max-width: 14rem;
      padding: 0 var(--fg-space-2);
      overflow: hidden;
      color: var(--_ink-muted, var(--fg-text-muted));
      font-size: var(--fg-text-sm);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .variant {
      gap: var(--fg-space-3);

      &[aria-checked='true'] fg-shape-icon {
        color: var(--fg-primary);
      }
    }

    .variant__label {
      flex: 1;
    }

    .list {
      max-width: 22rem;
      max-height: 60vh;
      overflow: auto;
    }

    @media (max-width: 900px) {
      .tool__label,
      .what {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .tool {
        transition: none;
      }
    }
  `,
})
export class VisualToolbar {
  protected readonly t = inject(I18n).t;
  protected readonly visual = inject(VisualEditor);
  private readonly canvas = inject(DiagramCanvas);
  protected readonly shortcuts = inject(Shortcuts);
  private readonly variantTrigger = viewChild('variantTrigger', {
    read: CdkMenuTrigger,
  });
  private readonly connectTrigger = viewChild('connectTrigger', {
    read: CdkMenuTrigger,
  });

  constructor() {
    // A shortcut asked for a menu: open it, with the keyboard in it.
    effect(() => {
      const request = this.visual.menuRequest();
      if (!request) return;
      untracked(() => {
        const trigger =
          request.menu === 'connect'
            ? this.connectTrigger()
            : this.variantTrigger();
        if (!trigger) return;
        trigger.open();
        setTimeout(() => trigger.getMenu()?.focusFirstItem('keyboard'));
      });
    });
  }

  protected readonly icons = {
    add: Plus,
    addConnected: SquarePlus,
    addMember: ListPlus,
    select: MousePointer2,
    text: Pencil,
    shape: Shapes,
    connect: Cable,
    group: Group,
    ungroup: Ungroup,
    delete: Trash2,
    reset: RotateCcw,
    chevron: ChevronDown,
    info: Info,
  };

  protected readonly addText = computed(() => {
    switch (this.visual.document()?.addLabel) {
      case 'participant':
        return msg('Add participant');
      case 'entity':
        return msg('Add entity');
      default:
        return msg('Add node');
    }
  });

  protected readonly addTitle = computed(() => {
    switch (this.visual.document()?.addLabel) {
      case 'participant':
        return msg('Add a participant');
      case 'entity':
        return msg('Add an entity');
      default:
        return msg('Add a node');
    }
  });

  protected readonly addConnectedText = computed(() =>
    this.visual.document()?.addLabel === 'entity'
      ? msg('Add a related entity')
      : msg('Add a connected node'),
  );

  protected readonly addConnectedTitle = computed(() =>
    this.visual.document()?.addLabel === 'entity'
      ? msg('Add an entity related to this one')
      : msg('Add a node connected from this one'),
  );

  /** What is selected, in words. */
  protected readonly summary = computed(() => {
    const selection = this.visual.selection();
    if (selection.length === 1) return this.visual.nameOf(selection[0]);
    return selection.length > 1
      ? this.t('{n} selected', { n: selection.length })
      : '';
  });

  protected readonly connectText = computed(() => {
    switch (this.visual.selected()?.ref.type) {
      case 'participant':
        return msg('Connect to… (or drag from a handle on the participant)');
      case 'group':
        return msg('Connect to… (or drag from a handle on the group)');
      default:
        if (this.visual.document()?.addLabel === 'entity') {
          return msg('Relate to… (or drag from a handle on the entity)');
        }
        return msg('Connect to… (or drag from a handle on the node)');
    }
  });

  /** "Shape", "Arrow style"…: what the variants of the selection are. */
  protected readonly variantText = computed(() => {
    switch (this.visual.selected()?.ref.type) {
      case 'node':
        return msg('Shape');
      case 'participant':
        return msg('Drawn as');
      default:
        return msg('Line style');
    }
  });

  protected readonly canGroup = computed(() => {
    const selection = this.visual.selection();
    return (
      !!this.visual.document()?.supportsGroups &&
      selection.length > 0 &&
      selection.every((element) => element.canGroup)
    );
  });

  /** What the selected element can be connected to. */
  protected readonly targets = computed(() => {
    const document = this.visual.document();
    const from = this.visual.selected();
    if (!document || !from) return [];
    // (Back to itself as well: a loop is a connection like any other.)
    return document.elements.filter((element) => element.canConnect);
  });

  // What a tool does may take the tool away (there is no "Ungroup" once
  // the group is gone): the canvas then takes the focus, so that it is not
  // lost — and Delete, Enter… go on working on what is selected.
  protected add(connected = false): void {
    this.visual.add(connected);
    this.canvas.keepFocus();
  }

  protected addMember(): void {
    this.visual.addMember();
    this.canvas.keepFocus();
  }

  protected setVariant(variant: string, group?: string): void {
    this.visual.setVariant(variant, group);
    this.canvas.keepFocus();
  }

  /** What a menu of choices is set to, in words. */
  protected valueLabel(group: VariantGroup): string {
    return (
      group.options.find((option) => option.id === group.value)?.label ??
      group.value ??
      ''
    );
  }

  protected connectTo(to: DiagramRef): void {
    const from = this.visual.selected();
    if (from) this.visual.connect(from.ref, to);
    this.canvas.keepFocus();
  }

  protected group(): void {
    this.visual.group();
    this.canvas.keepFocus();
  }

  protected ungroup(): void {
    this.visual.ungroup();
    this.canvas.keepFocus();
  }

  protected remove(): void {
    this.visual.delete();
    this.canvas.keepFocus();
  }
}
