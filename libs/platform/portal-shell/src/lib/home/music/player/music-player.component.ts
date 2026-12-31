import { CdkDrag, CdkDragHandle } from "@angular/cdk/drag-drop";
import {
  ChangeDetectionStrategy,
  Component,
  Renderer2,
  afterNextRender,
  inject,
  viewChild,
  type ElementRef
} from "@angular/core";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faForwardStep, faGripVertical, faPause, faPlay, faXmark } from "@fortawesome/free-solid-svg-icons";
import { MusicPlaybackService } from "./music-playback.service";

@Component({
  selector: "fuzzy-waddle-music-player",
  imports: [CdkDrag, CdkDragHandle, FaIconComponent],
  templateUrl: "./music-player.component.html",
  styleUrl: "./music-player.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MusicPlayerComponent {
  protected readonly playback = inject(MusicPlaybackService);
  protected readonly pauseIcon = faPause;
  protected readonly playIcon = faPlay;
  protected readonly nextIcon = faForwardStep;
  protected readonly dragIcon = faGripVertical;
  protected readonly closeIcon = faXmark;
  private readonly audioMount = viewChild.required<ElementRef<HTMLDivElement>>("audioMount");

  constructor() {
    const renderer = inject(Renderer2);
    afterNextRender(() => {
      renderer.setStyle(this.playback.audio, "width", "100%");
      renderer.setAttribute(this.playback.audio, "aria-label", "Soundtrack playback controls");
      renderer.appendChild(this.audioMount().nativeElement, this.playback.audio);
    });
  }
}
