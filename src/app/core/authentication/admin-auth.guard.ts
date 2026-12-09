import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import {
  APP_STORE_APPROVAL_PARAM,
  appStoreApprovalId,
} from '../app-store/app-store-event-approval.models';
import { AdminAuthenticationService } from './admin-authentication.service';

export const adminAuthGuard: CanActivateFn = (route) => {
  const authenticationService = inject(AdminAuthenticationService);
  const router = inject(Router);

  return authenticationService.getCurrentUser().pipe(
    map(() => true),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        const approval = appStoreApprovalId(route?.queryParamMap?.get(APP_STORE_APPROVAL_PARAM));
        return of(
          approval
            ? new RedirectCommand(
                router.createUrlTree(['/login'], {
                  queryParams: { [APP_STORE_APPROVAL_PARAM]: approval },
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
