import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { APP_STORE_APPROVAL_PARAM, appStoreApprovalId } from '../../core/app-store/app-store-event-approval.models';
import { APP_STORE_SCREENSHOT_BATCH_PARAM } from '../../core/app-store/app-store-screenshot.models';
import { finalize } from 'rxjs';
import { AdminAuthenticationService } from '../../core/authentication/admin-authentication.service';
import {
  AdminThemePreference,
  AdminThemeService,
} from '../../core/theme/admin-theme.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly authenticationService = inject(AdminAuthenticationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly theme = inject(AdminThemeService);

  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly loginForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(320)],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(128)],
    }),
  });

  setTheme(event: Event): void {
    const preference = (event.target as HTMLSelectElement).value as AdminThemePreference;
    this.theme.setPreference(preference);
  }

  submit(): void {
    this.loginForm.markAllAsTouched();

    if (this.loginForm.invalid || this.isLoading()) {
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);
    const { email, password } = this.loginForm.getRawValue();
    const loginRequest = this.authenticationService.login(email, password);
    this.loginForm.controls.password.reset();

    loginRequest
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: () => {
          const approval = appStoreApprovalId(this.route.snapshot.queryParamMap.get(APP_STORE_APPROVAL_PARAM));
          const screenshot = appStoreApprovalId(this.route.snapshot.queryParamMap.get(APP_STORE_SCREENSHOT_BATCH_PARAM));
          if (approval || screenshot) {
            void this.router.navigate(['/'], {
              queryParams: {
                ...(approval ? { [APP_STORE_APPROVAL_PARAM]: approval } : {}),
                ...(screenshot ? { [APP_STORE_SCREENSHOT_BATCH_PARAM]: screenshot } : {}),
              },
              replaceUrl: true,
            });
          } else {
            void this.router.navigate(['/dashboard']);
          }
        },
        error: (error: unknown) => {
          this.errorMessage.set(
            error instanceof HttpErrorResponse && error.status === 401
              ? 'Invalid email or password.'
              : 'Unable to connect to AppCore. Please try again.',
          );
        },
      });
  }
}
