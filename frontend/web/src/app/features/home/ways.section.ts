import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n.service';

/**
 * The second sheet of the homepage: the ways one diagram can be changed,
 * each with a small detail drawn next to it.
 */
@Component({
  selector: 'fg-home-ways',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fg-film fg-sheet' },
  template: `
    <section class="ways" aria-labelledby="ways-title">
      <h2 id="ways-title" class="title">
        {{ t('One diagram, three ways to change it') }}
      </h2>
      <dl class="rows">
        <div class="row">
          <dt>{{ t('As code') }}</dt>
          <dd>
            {{
              t(
                'A few lines of Mermaid syntax in an editor that completes what you type and marks the line that is wrong. The drawing follows while you write.'
              )
            }}
          </dd>
          <div class="detail detail--code" aria-hidden="true">
            <p>
              <i>3</i>pay <b>--&gt;</b>|yes| pack[Pack the par<span
                class="caret"
              ></span>
            </p>
            <p class="wrong">
              <i>4</i>pack <u>-&gt;</u>
              ship[Hand to courier]
            </p>
            <p class="note">{{ t('Line 4 does not draw yet') }}</p>
          </div>
        </div>
        <div class="row">
          <dt>{{ t('On the canvas') }}</dt>
          <dd>
            {{
              t(
                'Click a step to rename it, drag from one step to another to connect them, delete what you select. The code changes with it, and undo covers both.'
              )
            }}
          </dd>
          <svg
            class="detail detail--canvas"
            viewBox="0 0 280 104"
            aria-hidden="true"
            focusable="false"
          >
            <rect class="picked" x="8" y="30" width="104" height="44" />
            <text class="on-picked" x="60" y="57">
              {{ t('Pack the parcel') }}
            </text>
            <path
              class="handle"
              d="M4 26h8v8H4zM108 26h8v8h-8zM4 70h8v8H4zM108 70h8v8h-8z"
            />
            <path class="pull" pathLength="1" d="M116 52h54" />
            <path class="pointer" d="M170 46l14 6-6 2-2 6z" />
            <rect class="target" x="196" y="30" width="78" height="44" />
            <text x="235" y="57">{{ t('Ship') }}</text>
          </svg>
        </div>
        <div class="row">
          <dt>{{ t('Together') }}</dt>
          <dd>
            {{
              t(
                "Everyone who has the diagram open edits the same document and sees each other's cursor. Share it with a person by email or with anybody by link."
              )
            }}
          </dd>
          <div class="detail detail--code" aria-hidden="true">
            <p>
              <i>5</i>pack <b>--&gt;</b> ship[Hand to c<span
                class="flag flag--agent"
                >{{ t('Agent') }}</span
              >
            </p>
            <p>
              <i>6</i>ship <b>--&gt;</b> done([Deliv<span class="flag">{{
                t('Grace')
              }}</span>
            </p>
            <p class="faces">
              <span>GH</span><span class="agent">AG</span
              ><em>{{ t('2 here now') }}</em>
            </p>
          </div>
        </div>
        <div class="row">
          <dt>{{ t('And keep it') }}</dt>
          <dd>
            {{
              t(
                'Every change is a version you can go back to. Export as SVG, PNG or PDF.'
              )
            }}
          </dd>
          <table class="detail detail--revs" aria-hidden="true">
            <caption class="fg-lettering">
              {{
                t('Sample history')
              }}
            </caption>
            <tbody>
              <tr>
                <th class="fg-lettering">{{ t('Rev') }}</th>
                <th class="fg-lettering">{{ t('By') }}</th>
                <th class="fg-lettering">{{ t('When') }}</th>
              </tr>
              <tr class="latest">
                <td>7</td>
                <td>{{ t('Agent') }}</td>
                <td>{{ t('2 min ago') }}</td>
              </tr>
              <tr>
                <td>6</td>
                <td>{{ t('Grace') }}</td>
                <td>{{ t('10 min ago') }}</td>
              </tr>
              <tr>
                <td>5</td>
                <td>{{ t('Grace and Ada') }}</td>
                <td>{{ t('Yesterday') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </dl>
    </section>
    <span class="fg-sheet__mark fg-lettering" aria-hidden="true">{{
      t('Sheet 02 / 04')
    }}</span>
  `,
  styleUrl: './ways.section.scss',
})
export class HomeWays {
  protected readonly t = inject(I18n).t;
}
