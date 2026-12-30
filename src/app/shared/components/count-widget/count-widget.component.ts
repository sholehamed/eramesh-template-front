import { Component, Input } from '@angular/core';
import { MatCardModule } from "@angular/material/card";

@Component({
  selector: 'app-count-widget',
  imports: [MatCardModule],
  template: `@if (compact) {
    <mat-card class="metric">
      <span class="metric-icon material-symbols-outlined" aria-hidden="true">{{Icon}}</span>
      <span>{{Title}}</span><strong>{{Value}}</strong>
    </mat-card>
  } @else {<mat-card class="total-courses-card mb-25 border-radius d-block bg-white border-0 shadow-none">
    <mat-card-content>
        <span class="d-block">
            {{Title}}
        </span>
        <h5 class="mb-0">
            {{Value}}
        </h5>
        <div class="icon ml-auto mr-auto text-secondary bg-secondary-100 rounded-circle mx-auto d-flex align-items-center justify-content-center">
            <i class="material-symbols-outlined">
                {{Icon}}
            </i>
        </div>
        <!-- <div class="info d-flex align-items-center justify-content-between">
            <span class="d-block">
                This Month
            </span>
            <span class="lh-1 text-success">
                <i class="material-symbols-outlined">
                    trending_up
                </i>
            </span>
        </div> -->
    </mat-card-content>
</mat-card>}`,
  styles: `
:host { min-width: 0; }
mat-card.metric { display:grid; height:100%; align-content:center; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:var(--space-2) var(--space-6); padding:var(--space-9); border:1px solid var(--borderColor); border-radius:var(--radius-panel); background:var(--cardBgColor); color:var(--bodyColor); font-size:var(--type-body); }
.metric strong { grid-column:2; color:var(--headingColor); font-size:var(--type-metric); line-height:1.35; overflow-wrap:anywhere; }
.metric-icon { grid-row:1 / 3; padding:var(--space-5); border-radius:var(--radius-tile); color:var(--metric-color,var(--primaryColor)); background:color-mix(in srgb,currentColor 12%,transparent); }
@media(max-width:600px){mat-card.metric{padding:var(--space-6);grid-template-columns:1fr;align-content:space-between;font-size:var(--type-control)}.metric strong{grid-column:1;font-size:var(--type-metric-mobile)}.metric-icon{grid-row:auto;justify-self:start;padding:var(--space-3);font-size:20px}}
.total-courses-card {
    .mat-mdc-card-content {
        h5 {
            font-size: var(--type-value);
            margin-top: 5px;
        }
        .icon {
            width: 77px;
            height: 77px;
            margin: {
                top: 15px;
                bottom: 15px;
            };
            i {
                font-size: 32px;
            }
        }
        .info {
            span {
                font-size: var(--type-control);

                i {
                    font-size: 20px;
                }
            }
        }
    }
}

/* Max width 767px */
@media only screen and (max-width : 767px) {

    .total-courses-card {
        .mat-mdc-card-content {
            h5 {
                font-size: var(--type-value-mobile);
                margin-top: 7px;
            }
            .icon {
                width: 60px;
                height: 60px;
                margin: {
                    top: 10px;
                    bottom: 10px;
                };
                i {
                    font-size: 28px;
                }
            }
        }
    }

}

/* Min width 576px to Max width 767px */
@media only screen and (min-width : 576px) and (max-width : 767px) {}

/* Min width 768px to Max width 991px */
@media only screen and (min-width : 768px) and (max-width : 991px) {

    .total-courses-card {
        .mat-mdc-card-content {
            h5 {
                font-size: var(--type-value-tablet);
                margin-top: 7px;
            }
            .icon {
                width: 75px;
                height: 75px;
            }
        }
    }

}

/* Min width 992px to Max width 1199px */
@media only screen and (min-width : 992px) and (max-width : 1199px) {}

/* Min width 1200px to Max width 1399px */
@media only screen and (min-width: 1200px) and (max-width: 1399px) {}

/* Min width 1600px */
@media only screen and (min-width: 1600px) {}`,
})
export class CountWidgetComponent {

  @Input() compact = false;
  @Input() Icon!:string;
  @Input() Title!:string;
  @Input() Value!:number;


}
