import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Observable, Subject } from 'rxjs';
import { AdminAuthenticationService } from '../../core/authentication/admin-authentication.service';
import { LoginComponent } from './login';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let loginResult: Subject<void>;
  let authenticationService: { login: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let route: { snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> } };

  beforeEach(async () => {
    loginResult = new Subject<void>();
    authenticationService = {
      login: vi.fn((): Observable<void> => loginResult.asObservable()),
    };
    router = { navigate: vi.fn().mockResolvedValue(true) };
    route = { snapshot: { queryParamMap: convertToParamMap({}) } };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AdminAuthenticationService, useValue: authenticationService },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function enterValidCredentials(): void {
    component.loginForm.setValue({ email: 'admin@example.com', password: 'secret' });
    fixture.detectChanges();
  }

  function submitButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
  }

  it('starts with an invalid form', () => {
    const logo = fixture.nativeElement.querySelector('.login-logo') as HTMLImageElement;
    expect(logo.getAttribute('src')).toBe('/assets/appcore-logo.png');
    expect(fixture.nativeElement.querySelector('#login-title')?.textContent).toContain(
      'App Core Admin',
    );
    expect(component.loginForm.invalid).toBe(true);
    expect(submitButton().disabled).toBe(true);
  });

  it('allows choosing the dark theme before signing in', () => {
    const themeSelect = fixture.nativeElement.querySelector('.theme-picker select') as HTMLSelectElement;
    themeSelect.value = 'dark';
    themeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('enables submission for a valid email and password', () => {
    enterValidCredentials();
    expect(component.loginForm.valid).toBe(true);
    expect(submitButton().disabled).toBe(false);
  });

  it('shows validation for an invalid email', () => {
    component.loginForm.controls.email.setValue('not-an-email');
    component.loginForm.controls.email.markAsTouched();
    component.loginForm.controls.password.setValue('secret');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#email-error')?.textContent).toContain(
      'Enter a valid email address.',
    );
  });

  it('navigates to the dashboard after a successful login', () => {
    enterValidCredentials();
    component.submit();
    loginResult.next();
    loginResult.complete();

    expect(authenticationService.login).toHaveBeenCalledWith('admin@example.com', 'secret');
    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
    expect(component.isLoading()).toBe(false);
  });

  it('returns to the directly addressable approval after signing in', () => {
    const id = '00000000-0000-4000-8000-000000000011';
    route.snapshot.queryParamMap = convertToParamMap({ appStoreApproval: id });
    enterValidCredentials();
    component.submit();
    loginResult.next();
    loginResult.complete();
    expect(router.navigate).toHaveBeenCalledWith(['/'], {
      queryParams: { appStoreApproval: id }, replaceUrl: true,
    });
  });

  it('returns to the directly addressable screenshot batch after signing in', () => {
    const id = '00000000-0000-4000-8000-000000000011';
    route.snapshot.queryParamMap = convertToParamMap({ appStoreScreenshotBatch: id });
    enterValidCredentials();
    component.submit();
    loginResult.next();
    loginResult.complete();
    expect(router.navigate).toHaveBeenCalledWith(['/'], {
      queryParams: { appStoreScreenshotBatch: id }, replaceUrl: true,
    });
  });

  it('shows the invalid credentials message for HTTP 401', () => {
    enterValidCredentials();
    component.submit();
    loginResult.error(new HttpErrorResponse({ status: 401 }));

    expect(component.errorMessage()).toBe('Invalid email or password.');
    expect(component.isLoading()).toBe(false);
  });

  it('shows the connection message for other errors', () => {
    enterValidCredentials();
    component.submit();
    loginResult.error(new HttpErrorResponse({ status: 500 }));

    expect(component.errorMessage()).toBe('Unable to connect to AppCore. Please try again.');
    expect(component.isLoading()).toBe(false);
  });

  it('disables the submit button while login is in progress', () => {
    enterValidCredentials();
    component.submit();
    fixture.detectChanges();

    expect(component.isLoading()).toBe(true);
    expect(submitButton().disabled).toBe(true);
  });
});
