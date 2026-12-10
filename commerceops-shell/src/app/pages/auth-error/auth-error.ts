import {
  ChangeDetectionStrategy,
  Component,
} from '@angular/core';

import { RouterLink } from '@angular/router';

@Component({
  selector: 'co-auth-error',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './auth-error.html',
  styleUrl: './auth-error.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthError {}
