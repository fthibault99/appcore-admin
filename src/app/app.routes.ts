import { AsoComponent } from './features/aso/aso';
import { SharedAlbumsComponent } from './features/shared-albums/shared-albums';
import { MealAgainComponent } from './features/mealagain/mealagain';
import { MealAgainDetailComponent } from './features/mealagain-detail/mealagain-detail';
import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { APP_STORE_SCREENSHOT_BATCH_PARAM } from './core/app-store/app-store-screenshot.models';
import { APP_STORE_APPROVAL_PARAM, appStoreApprovalId } from './core/app-store/app-store-event-approval.models';
import { DashboardComponent } from './features/dashboard/dashboard';
import { LoginComponent } from './features/login/login';
import { adminAuthGuard } from './core/authentication/admin-auth.guard';
import { AnalyticsEventsComponent } from './features/analytics-events/analytics-events';
import { AnalyticsEventDetailComponent } from './features/analytics-event-detail/analytics-event-detail';
import { RecipesComponent } from './features/recipes/recipes';
import { RecipeDetailComponent } from './features/recipe-detail/recipe-detail';
import { BarcodesComponent } from './features/barcodes/barcodes';
import { BarcodeDetailComponent } from './features/barcode-detail/barcode-detail';
import { OpenAIUsageComponent } from './features/openai-usage/openai-usage';
import { OpenAIUsageDetailComponent } from './features/openai-usage-detail/openai-usage-detail';
import { OpenAIPricesComponent } from './features/openai-prices/openai-prices';
import { DeepResearchComponent } from './features/deep-research/deep-research';
import { ChatComponent } from './features/chat/chat';
import { AppStoreNotificationsComponent } from './features/app-store-notifications/app-store-notifications';
import { AppStoreNotificationDetailComponent } from './features/app-store-notification-detail/app-store-notification-detail';
import { AppStoreApplicationsComponent } from './features/app-store-applications/app-store-applications';
import { VoiceInboxComponent } from './features/voice-inbox/voice-inbox';
import { DishRecreationComponent } from './features/dish-recreation/dish-recreation';
import { RecipeDiscoveryComponent } from './features/recipe-discovery/recipe-discovery';
import { RecipeExtractionDomainsComponent } from './features/recipe-extraction-domains/recipe-extraction-domains';
import { BricksetSetsComponent } from './features/brickset-sets/brickset-sets';
import { BricksetSetDetailComponent } from './features/brickset-set-detail/brickset-set-detail';
import { BricksetUsageComponent } from './features/brickset-usage/brickset-usage';
import { BrickSetDescriptionsComponent } from './features/brick-set-descriptions/brick-set-descriptions';
import { RevoqraUsersComponent } from './features/revoqra-users/revoqra-users';
import { RevoqraEventsComponent } from './features/revoqra-events/revoqra-events';
import { RevoqraEventDetailComponent } from './features/revoqra-event-detail/revoqra-event-detail';
import { RevoqraEntitlementsComponent } from './features/revoqra-entitlements/revoqra-entitlements';
import { RevoqraProfilesComponent } from './features/revoqra-profiles/revoqra-profiles';
import { RevoqraCreditsComponent } from './features/revoqra-credits/revoqra-credits';

import { AppStoreRatingsComponent } from './features/app-store-ratings/app-store-ratings';

import { AppStoreConnectionsComponent } from './features/app-store-connections/app-store-connections';

export const routes: Routes = [
  { path: 'aso', component: AsoComponent, canActivate: [adminAuthGuard] },
  { path: 'brick-collector/shared-albums', component: SharedAlbumsComponent, canActivate: [adminAuthGuard] },
  { path: 'app-store/connections', component: AppStoreConnectionsComponent, canActivate: [adminAuthGuard] },
  { path: 'mealagain', component: MealAgainComponent, canActivate: [adminAuthGuard] },
  { path: 'mealagain/:userId', component: MealAgainDetailComponent, canActivate: [adminAuthGuard] },
  { path: 'login', component: LoginComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [adminAuthGuard] },
  { path: 'analytics/events', component: AnalyticsEventsComponent, canActivate: [adminAuthGuard] },
  {
    path: 'app-store/notifications',
    component: AppStoreNotificationsComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'app-store/ratings',
    component: AppStoreRatingsComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'app-store/applications/:applicationId/promotions/:campaignId',
    loadComponent: () => import('./features/app-store-promotions/promotion-detail').then(m => m.PromotionDetailComponent),
    canActivate: [adminAuthGuard],
  },
  {
    path: 'app-store/applications/:applicationId/promotions',
    loadComponent: () => import('./features/app-store-promotions/promotion-list').then(m => m.PromotionListComponent),
    canActivate: [adminAuthGuard],
  },
  {
    path: 'app-store/applications',
    component: AppStoreApplicationsComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'app-store/notifications/:notificationId',
    component: AppStoreNotificationDetailComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'analytics/events/:eventId',
    component: AnalyticsEventDetailComponent,
    canActivate: [adminAuthGuard],
  },
  { path: 'recipes', component: RecipesComponent, canActivate: [adminAuthGuard] },
  { path: 'recipes/:recipeId', component: RecipeDetailComponent, canActivate: [adminAuthGuard] },
  {
    path: 'recipe-extraction-domains',
    component: RecipeExtractionDomainsComponent,
    canActivate: [adminAuthGuard],
  },
  { path: 'barcodes', component: BarcodesComponent, canActivate: [adminAuthGuard] },
  { path: 'barcodes/:barcodeId', component: BarcodeDetailComponent, canActivate: [adminAuthGuard] },
  { path: 'brickset', component: BricksetSetsComponent, canActivate: [adminAuthGuard] },
  { path: 'brickset/usage', component: BricksetUsageComponent, canActivate: [adminAuthGuard] },
  {
    path: 'brickset/descriptions',
    component: BrickSetDescriptionsComponent,
    canActivate: [adminAuthGuard],
  },
  { path: 'brickset/:setId', component: BricksetSetDetailComponent, canActivate: [adminAuthGuard] },
  { path: 'revoqra', component: RevoqraUsersComponent, canActivate: [adminAuthGuard] },
  {
    path: 'revoqra/entitlements',
    component: RevoqraEntitlementsComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'revoqra/research-profiles',
    component: RevoqraProfilesComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'revoqra/users/:userId/credits',
    component: RevoqraCreditsComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'revoqra/billing-events',
    component: RevoqraEventsComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'revoqra/billing-events/:eventId',
    component: RevoqraEventDetailComponent,
    canActivate: [adminAuthGuard],
  },
  { path: 'openai/usage', component: OpenAIUsageComponent, canActivate: [adminAuthGuard] },
  {
    path: 'openai/usage/:usageId',
    component: OpenAIUsageDetailComponent,
    canActivate: [adminAuthGuard],
  },
  { path: 'openai/prices', component: OpenAIPricesComponent, canActivate: [adminAuthGuard] },
  { path: 'openai/deep-research', component: DeepResearchComponent, canActivate: [adminAuthGuard] },
  { path: 'openai/chat', component: ChatComponent, canActivate: [adminAuthGuard] },
  { path: 'openai/voice-inbox', component: VoiceInboxComponent, canActivate: [adminAuthGuard] },
  {
    path: 'openai/dish-recreation',
    component: DishRecreationComponent,
    canActivate: [adminAuthGuard],
  },
  {
    path: 'openai/recipe-discovery',
    component: RecipeDiscoveryComponent,
    canActivate: [adminAuthGuard],
  },
  // The static host serves the root index directly, including after a reload.
  {
    path: '',
    pathMatch: 'full',
    component: AppStoreConnectionsComponent,
    canMatch: [() => {
      const params = inject(Router).currentNavigation()?.extractedUrl.queryParamMap;
      return !!(appStoreApprovalId(params?.get(APP_STORE_APPROVAL_PARAM)) ||
        appStoreApprovalId(params?.get(APP_STORE_SCREENSHOT_BATCH_PARAM)));
    }],
    canActivate: [adminAuthGuard],
  },
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: '**', redirectTo: 'login' },
];
