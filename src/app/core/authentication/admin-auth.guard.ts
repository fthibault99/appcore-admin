import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import {
  APP_STORE_APPROVAL_PARAM,
  appStoreApprovalId,
} from '../app-store/app-store-event-approval.models';
import { APP_STORE_SCREENSHOT_BATCH_PARAM } from '../app-store/app-store-screenshot.models';
import { AdminAuthenticationService } from './admin-authentication.service';

export const adminAuthGuard: CanActivateFn = (route) => {
  const authenticationService = inject(AdminAuthenticationService);
  const router = inject(Router);

  return authenticationService.getCurrentUser().pipe(
    map(() => true),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        const approval = appStoreApprovalId(route?.queryParamMap?.get(APP_STORE_APPROVAL_PARAM));
        const screenshot = appStoreApprovalId(route?.queryParamMap?.get(APP_STORE_SCREENSHOT_BATCH_PARAM));
        return of(
          approval || screenshot
            ? new RedirectCommand(
                router.createUrlTree(['/login'], {
                  queryParams: {
                    ...(approval ? { [APP_STORE_APPROVAL_PARAM]: approval } : {}),
                    ...(screenshot ? { [APP_STORE_SCREENSHOT_BATCH_PARAM]: screenshot } : {}),
                  },
                }),
                { skipLocationChange: true },
              )
            : router.createUrlTree(['/login']),
        );
      }
      return of(false);
    }),
  );
};
